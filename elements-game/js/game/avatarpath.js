// Chapter Three, "The Sage in the Clouds": the way to the Avatar State.
// At the start of the story the Avatar State cannot be called up at all (it only stirs in the scenes of the story).
// Sefa's wind chime leads Arin to Hawk's Peak, where Sage Elun lives on a ledge above the clouds. He teaches slowly,
// one lesson at a time, days apart: the breath (on the meditation stone), the summit (in a storm on the peak's top),
// the shadow of fear (shades to face without the Avatar State), and the first light (entering the state for the first
// time, on purpose, and staying in control). Then the Ashen Host comes up the mountain from every side; when there are
// too many the friends call out, the button blazes, and in the Avatar State Arin raises a mountain out of the earth.
// After that the state wakes only when the danger is truly great.
import * as THREE from 'three';
import { OUTER } from '../world/layout.js';
import { Soldier, fireBolt } from '../actors/soldier.js';
import { dress } from '../actors/attire.js';
import { rand, pick } from '../core/util.js';
import { SCENES } from './saga.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const H = OUTER.hermit, PK = OUTER.peakE;
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const SPOT = {
  center: V(H.x, 0, H.z), stone: V(H.x + 6, 0, H.z + 4), sage: V(H.x + 2.5, 0, H.z + 0.5), hut: V(H.x - 14, 0, H.z - 12),
  summit: V(PK.x, PK.top, PK.z),
};

export const SAGE = { id: 'sage', era: 'present', name: 'החכם אֵלוּן', nameEn: 'Sage Elun', head: 'Male_Adult_03', body: 'Male_Adult_03', height: 1.66, bald: true, attire: ['air', 'elder'], cape: 0xf2e6c8, capeLen: 1.4,
  voice: { g: 'm', pitch: 0.78, rate: 0.85, idx: 3 } };

const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const AP_DIALOGUES = {
  sage_meet: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'So the chime still remembers the way. Sefa always tied her bells too tight.', 'אז הפעמון עוד זוכר את הדרך. ספה תמיד קשרה את הפעמונים שלה חזק מדי.', 'b'),
    b: line('hero', 'You knew Elder Sefa?', 'הכרת את הזקנה ספה?', 'c'),
    c: line('sage', 'I taught her to sit still. It took eleven years. She taught me to laugh. That took longer.', 'לימדתי אותה לשבת בשקט. זה לקח אחת־עשרה שנים. היא לימדה אותי לצחוק. זה לקח יותר.', 'd', { face: 'smile' }),
    d: line('sage', 'I am Elun. I sat with the Masters who came before you, child. And I can see it in you: something enormous, sleeping.', 'אני אֵלוּן. ישבתי עם המאסטרים שהיו לפניך, ילד. ואני רואה את זה בך: משהו עצום, ישן.', 'e'),
    e: line('hero', 'The light. In the storm, in the ice… it came by itself. I cannot call it.', 'האור. בסערה, בקרח… הוא בא לבד. אני לא יכול לקרוא לו.', 'f'),
    f: line('sage', 'Good. A power that answers before you are ready is a flood, not a gift. You will not touch it until you have learned to hold it.', 'טוב. כוח שעונה לפני שאתה מוכן הוא שיטפון, לא מתנה. לא תיגע בו עד שתלמד להחזיק אותו.', 'g', { face: 'concern' }),
    g: { choices: [
      { en: 'Then teach me. Please.', he: 'אז תלמד אותי. בבקשה.', next: 'h' },
      { en: 'How long will it take?', he: 'כמה זמן זה ייקח?', next: 'h2' },
    ] },
    h: line('sage', 'Slowly. One breath at a time. Go and sit on the stone, there, in the ring of the four.', 'לאט. נשימה אחת בכל פעם. לך ושב על האבן, שם, במעגל של הארבעה.', 'end'),
    h2: line('sage', 'As long as it takes, and not one day less. Go and sit on the stone, there, in the ring of the four.', 'כמה שזה ייקח, ולא יום אחד פחות. לך ושב על האבן, שם, במעגל של הארבעה.', 'end'),
  } },
  sage_l1: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'You fidgeted four hundred times. On the second day you will fidget two hundred. That is how mountains are climbed.', 'זזת ארבע מאות פעמים. ביום השני תזוז מאתיים. ככה מטפסים על הרים.', 'b', { face: 'smile' }),
    b: line('hero', 'I felt it, for a moment. Like a warm wind under my ribs.', 'הרגשתי את זה, לרגע. כמו רוח חמה מתחת לצלעות.', 'c'),
    c: line('sage', 'Then you have met it. Rest now. In three days, we climb.', 'אז פגשת אותו. עכשיו תנוח. בעוד שלושה ימים, נטפס.', 'end'),
  } },
  sage_l2a: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'The second lesson is up there, on the very top of the peak. Go. Sit where the storm is loudest, and listen under it.', 'השיעור השני נמצא שם למעלה, בראש הפסגה. לך. שב איפה שהסערה הכי חזקה, ותקשיב למה שמתחתיה.', 'b'),
    b: line('hero', 'And if the storm blows me off?', 'ואם הסערה תעיף אותי?', 'c'),
    c: line('sage', 'Then you will have learned to fly a little better. Take your bison, or your glider.', 'אז תלמד לעוף קצת יותר טוב. קח את הביזון או את הדאון, ותעלה לבד. החברים יחכו לך כאן.', 'end', { face: 'smile' }),
  } },
  sage_l2: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'You came back. And your eyes are different. What did you hear under the storm?', 'חזרת. והעיניים שלך אחרות. מה שמעת מתחת לסערה?', 'b'),
    b: line('hero', 'Voices. Many of them. As if every Master before me was sitting beside me.', 'קולות. הרבה. כאילו כל מאסטר שהיה לפניי ישב לידי.', 'c'),
    c: line('sage', 'They were. They always are. The power is not yours alone, child. It is a thousand hands, and they will lend it only to someone who is calm.', 'הם ישבו. הם תמיד יושבים. הכוח הזה לא רק שלך, ילד. הוא אלף ידיים, והן ישאילו אותו רק למי שרגוע.', 'end'),
  } },
  sage_l3a: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'Today is the hard one. Everyone who holds great power is afraid of something. Fear is the door the flood comes through.', 'היום השיעור הקשה. כל מי שמחזיק כוח גדול מפחד ממשהו. הפחד הוא הדלת שדרכה השיטפון נכנס.', 'b', { face: 'concern' }),
    b: line('sage', 'I will call up the shadows of what you fear. Face them with what you have learned. Not with the light. Only with yourself.', 'אני אקרא לצללים של מה שאתה מפחד ממנו. תתמודד איתם עם מה שלמדת. לא עם האור. רק עם עצמך.', 'c'),
    c: line('hero', '…The soldiers. The night the Sanctum burned.', '…החיילים. הלילה שבו המקדש נשרף.', 'd'),
    d: line('sage', 'Yes. Breathe, Arin. They are only as strong as you let them be.', 'כן. תנשום, ארין. הם חזקים רק כמה שאתה נותן להם להיות.', 'end'),
  } },
  sage_l3: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'You were afraid, and you stayed. That is all courage ever is.', 'פחדת, ונשארת. זה כל מה שאומץ אי פעם היה.', 'b'),
    b: line('hero', 'They felt so real…', 'הם הרגישו כל כך אמיתיים…', 'c'),
    c: line('sage', 'Fear always does. Rest. When the moon is full, you will be ready for the last lesson.', 'פחד תמיד מרגיש ככה. תנוח. כשהירח יהיה מלא, תהיה מוכן לשיעור האחרון.', 'end'),
  } },
  sage_l4a: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'The first light. Today you open the door yourself, on purpose, for the first time.', 'האור הראשון. היום אתה פותח את הדלת בעצמך, בכוונה, בפעם הראשונה.', 'b'),
    b: line('hero', 'What if I cannot close it again?', 'ומה אם לא אצליח לסגור אותה שוב?', 'c'),
    c: line('sage', 'Then I am here. Breathe in. Feel the thousand hands. And when you are ready, let it rise. Stay in it, calm, for a few breaths.', 'אז אני כאן. תנשום פנימה. תרגיש את אלף הידיים. וכשאתה מוכן, תן לזה לעלות. תישאר בתוכו, רגוע, כמה נשימות.', 'end'),
  } },
  sage_l4: { start: 'a', focus: 'sage', nodes: {
    a: line('sage', 'You held it. And you let it go. Do you understand what you just did, child?', 'החזקת אותו. ושחררת. אתה מבין מה עשית עכשיו, ילד?', 'b', { face: 'smile' }),
    b: line('hero', 'It was like… standing in the middle of a waterfall, and not falling.', 'זה היה כמו… לעמוד באמצע מפל, ולא ליפול.', 'c'),
    c: line('sage', 'Remember this: it will not come whenever you want it. It comes when the world truly needs it. Never for pride. Never for anger.', 'תזכור את זה: הוא לא יבוא מתי שתרצה. הוא בא כשהעולם באמת צריך אותו. אף פעם לא בשביל גאווה. אף פעם לא בשביל כעס.', 'd', { face: 'concern' }),
    d: line('miraw', 'Arin! Sage Elun! Down on the path, torches! Dozens of them!', 'ארין! החכם אֵלוּן! למטה בשביל, לפידים! עשרות!', 'end', { face: 'surprised' }),
  } },
  c3_after: { start: 'a', focus: 'miraw', nodes: {
    a: line('miraw', 'Arin… You raised a mountain. A whole mountain. Out of the ground.', 'ארין… הרמת הר. הר שלם. מתוך האדמה.', 'b', { face: 'surprised' }),
    b: line('tam', "I'm drawing it. Nobody will believe me, but I'm drawing it.", 'אני מצייר את זה. אף אחד לא יאמין לי, אבל אני מצייר את זה.', 'c'),
    c: line('hero', 'It was not only me. I felt them, all of them, the Masters before me. And I did not lose myself.', 'זה לא הייתי רק אני. הרגשתי אותם, את כולם, את המאסטרים שלפניי. ולא איבדתי את עצמי.', 'd'),
    d: line('sage', 'No, you did not. Now the light knows you, and you know the light. It will come when the danger is great, and only then.', 'לא, לא איבדת. עכשיו האור מכיר אותך, ואתה מכיר את האור. הוא יבוא כשהסכנה גדולה, ורק אז.', 'e'),
    e: line('sage', 'Go now. The Sovereign will hear of this mountain before the moon sets. And the north is waiting for you.', 'עכשיו לכו. הריבון ישמע על ההר הזה לפני שהירח ישקע. והצפון מחכה לכם.', 'end'),
  } },
};

const sage = (g) => g.npcById.sage?.pos;
export const AP_QUESTS = {
  c3_call: { main: true, chapter: 2, title: 'הפעמון שמצביע', titleEn: 'The Pointing Chime', reward: { xp: 60 }, stages: [
    { type: 'reach', r: 34, text: 'עוף/עופי עם הביזון (B) צפונה־מזרחה, אל מנזר הענן שעל פסגת הנץ', marker: (g) => V(H.x, g.terrain.heightAt(H.x, H.z) + 2, H.z), journal: 'פעמון הרוח של ספה צלצל לבד והצביע על פסגת הנץ. ספה סיפרה פעם על נזיר שחי מעל העננים ולימד את המאסטרים.' },
    { type: 'talk', npc: 'sage', dlg: 'sage_meet', text: 'דבר/י עם החכם אֵלוּן', marker: sage },
  ], onComplete: (g) => g.quests.start('c3_l1') },
  c3_l1: { main: true, chapter: 2, title: 'השיעור הראשון: הנשימה', titleEn: 'First Lesson: the Breath', reward: { xp: 50 }, stages: [
    { type: 'reach', r: 4, text: 'שב/י על אבן המדיטציה במעגל הארבעה', marker: (g) => SPOT.stone.clone().setY(g.terrain.heightAt(SPOT.stone.x, SPOT.stone.z) + 0.6), onDone: (g) => g.saga.scene('med1'), journal: 'החכם אֵלוּן לא ייתן לי לגעת בכוח עד שאלמד להחזיק אותו. השיעור הראשון: לשבת בשקט.' },
    { type: 'talk', npc: 'sage', dlg: 'sage_l1', text: 'דבר/י עם החכם אֵלוּן', marker: sage },
  ], onComplete: (g) => g.saga.scene('daysPass').then(() => g.quests.start('c3_l2')) },
  c3_l2: { main: true, chapter: 2, title: 'השיעור השני: הפסגה', titleEn: 'Second Lesson: the Summit', reward: { xp: 60 }, stages: [
    { type: 'talk', npc: 'sage', dlg: 'sage_l2a', text: 'דבר/י עם החכם אֵלוּן', marker: sage },
    { type: 'reach', r: 14, text: 'עלה/עלי לבד לראש פסגת הנץ, ושב/י למדיטציה בתוך הסערה', marker: () => SPOT.summit.clone(), onStart: (g) => { solo(g, true); g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; }, onLoad: (g) => { solo(g, true); g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; }, onDone: (g) => g.saga.scene('med2'), journal: 'השיעור השני: לשבת בראש הפסגה, בתוך הסערה, ולהקשיב למה שמתחתיה.' },
    { type: 'talk', npc: 'sage', dlg: 'sage_l2', text: 'חזור/חזרי אל החכם אֵלוּן במנזר הענן', marker: sage, onLoad: (g) => solo(g, true) },
  ], onComplete: (g) => { solo(g, false); return g.saga.scene('daysPass').then(() => g.quests.start('c3_l3')); } },
  c3_l3: { main: true, chapter: 2, title: 'השיעור השלישי: הצל', titleEn: 'Third Lesson: the Shadow', reward: { xp: 80, items: { draught: 2 } }, stages: [
    { type: 'talk', npc: 'sage', dlg: 'sage_l3a', text: 'דבר/י עם החכם אֵלוּן', marker: sage, onDone: (g) => g.saga.path.shades() },
    { type: 'kill', tag: 'shade', count: 4, text: 'עמוד/עמדי מול צללי הפחד — בלי מצב האווטאר', marker: (g) => g.saga.nearestFoe('shade'), onLoad: (g) => g.saga.path.shades(), journal: 'השיעור השלישי: הפחד הוא הדלת שדרכה השיטפון נכנס.' },
    { type: 'talk', npc: 'sage', dlg: 'sage_l3', text: 'דבר/י עם החכם אֵלוּן', marker: sage },
  ], onComplete: (g) => g.saga.scene('daysPass').then(() => g.quests.start('c3_l4')) },
  c3_l4: { main: true, chapter: 2, title: 'השיעור הרביעי: האור הראשון', titleEn: 'Fourth Lesson: the First Light', reward: { xp: 100 }, stages: [
    { type: 'talk', npc: 'sage', dlg: 'sage_l4a', text: 'דבר/י עם החכם אֵלוּן', marker: sage },
    { type: 'avatar', text: 'היכנס/י למצב האווטאר בפעם הראשונה — לחץ/י על הכפתור הזוהר (T)', marker: sage, onStart: (g) => g.saga.path.lvl(3),
      onDone: (g) => g.npcById.sage?.say(["Good. Don't grip it. Ride it. Breathe…", 'טוב. אל תתפוס אותו חזק. תרכב עליו. תנשום…'], true), journal: 'השיעור האחרון: לפתוח את הדלת בעצמי, בפעם הראשונה.' },
    { type: 'custom', avatarOK: true, text: 'הישאר/י במצב האווטאר, רגוע/ה, כמה נשימות', marker: sage, check: (g) => g.avatar?.active && g.avatar.t > 7 },
    { type: 'talk', npc: 'sage', dlg: 'sage_l4', text: 'דבר/י עם החכם אֵלוּן', marker: sage, onStart: (g) => g.saga.path.lvl(4) },
  ], onComplete: (g) => g.saga.scene('ambush') },
  c3_stand: { main: true, chapter: 2, title: 'כולם נגדך', titleEn: 'Everyone Against You', reward: { xp: 250, items: { draught: 3, coin: 30 } }, stages: [
    { type: 'custom', text: 'שרוד/י! צבא אומת האש מגיע מכל הכיוונים', marker: (g) => g.saga.nearestFoe('stand'), check: (g) => g.saga.path.callReady, onLoad: (g) => g.saga.path.standSetup() },
    { type: 'avatar', text: 'יש יותר מדי! לחץ/י על מצב האווטאר — עכשיו! (T)', marker: () => null, onLoad: (g) => g.saga.path.standSetup(), onDone: (g) => g.saga.scene('mountain') },
    { type: 'talk', npc: 'miraw', dlg: 'c3_after', text: 'דבר/י עם מירה, נאור והחכם', marker: (g) => g.npcById.miraw?.pos },
  ], onComplete: (g) => g.saga.path.finale() },
};

// ---------------- scenes ----------------
const front = (a, d, y) => { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); return V(s * d, y, c * d); };
// the summit is climbed alone: the friends stay behind with the Sage until he is back
export function solo(g, on) {
  [g.companion, g.companion2].forEach((n, i) => {
    if (!n || n.offstage) return;
    if (on) { n.leave(); n.placeAt(V(SPOT.sage.x - 7 - i * 1.7, 0, SPOT.sage.z + 1.5 + i * 0.9), Math.atan2(PK.x - SPOT.sage.x, PK.z - SPOT.sage.z)); n.held = true; n._solo = true; }
    else if (n._solo) { n._solo = false; n.held = false; n.faceYaw = undefined; n.join(); }
  });
}
// nobody but him near the place of meditation: the bison waits down on the ledge, the friends by the hut
function clearSpot(g, at) {
  const b = g.bison; if (b?.present && !b.rider && Math.hypot(b.pos.x - at.x, b.pos.z - at.z) < 16) { const p = V(SPOT.center.x - 6, 0, SPOT.center.z + 17); p.y = g.terrain.heightAt(p.x, p.z); g.saga.placeBison(p, 0); }
}
// sitting on a stone in the lotus, eyes closed, the camera circling slowly
function sit(g, hero, at, yaw) {
  hero.place(at.x, at.z, yaw); hero.scripted = true; hero.char.pose = { kind: 'lotus', k: 1, dur: 1, hold: true }; hero.char.eyesClosed = 1;
  return () => { hero.char.pose = null; hero.char.eyesClosed = 0; hero.scripted = false; };
}
// sitting ON the ground at height y (the pose folds the legs but keeps the hips where they stood: he used to hang in the air)
function seat(hero, y) { const h = hero.char.bones.hips.getWorldPosition(V(0, 0, 0)).y - hero.char.root.position.y; hero.pos.y = y + 0.13 - (h > 0.3 && h < 1.4 ? h : 0.92); }
function breath(g, p, col = 0xcfeaff) {
  g.particles.emit({ pos: p.clone().setY(p.y + 0.6), count: 30, radius: 1.8, spread: 0.05, vel: V(0, 0.3, 0), life: [1.2, 1.8], size: [0.06, 0.01], color: col, intensity: 2, alpha: [0, 1], sprite: 'glow', add: true, swirl: 2, swirlC: p.clone(), drag: 0.5 });
}
export const AP_SCENES = {
  // Chapter Three opens: the chime rings on its own
  async sageCall(c, g) {
    const hero = g.player, M = g.companion, N = g.companion2;
    c.mood('hope');
    c.closeUp(hero);
    g.audio._tone?.({ type: 'sine', f: 880, dur: 1.6, vol: 0.12 }); g.audio._tone?.({ type: 'sine', f: 1320, dur: 1.4, vol: 0.08 });
    await c.say(hero, 'The chime… It is ringing by itself. And it is pulling. That way, to the north-east.', 'הפעמון… הוא מצלצל לבד. והוא מושך. לשם, לצפון־מזרח.');
    if (M) { c.closeUp(M); await c.say(M, "Towards Hawk's Peak? Nobody lives up there. It's just rock and clouds.", 'לכיוון פסגת הנץ? אף אחד לא גר שם. זה רק סלע ועננים.', { face: 'surprised' }); }
    c.closeUp(hero);
    await c.say(hero, 'Elder Sefa once told me about a hermit above the clouds, who taught the Masters before me. I thought it was a bedtime story.', 'הזקנה ספה סיפרה לי פעם על נזיר שחי מעל העננים, שלימד את המאסטרים שלפניי. חשבתי שזה סיפור לפני השינה.');
    if (N) { c.closeUp(N); await c.say(N, 'Everything you thought was a bedtime story keeps turning out to be real. I am starting to worry about the one with the giant eels.', 'כל מה שחשבת שהוא סיפור לפני השינה מתברר כאמיתי. אני מתחיל לדאוג בקשר לסיפור עם הצלופחים הענקיים.', { face: 'concern' }); }
  },
  // a few days go by on the ledge
  async daysPass(c, g) {
    await c.fade(1, 1.2);
    g.sky.time = 6.4; g.sky.envTimer = 0; g.sky.setWeather('clear'); g.sky.weatherTimer = 300;
    await c.card('', pick(['שלושה ימים אחר כך', 'הימים עוברים במנזר הענן', 'כמה ימים אחר כך']), '', 2.6);
    const s = g.npcById.sage; if (s) s.placeAt(SPOT.sage, Math.PI * 0.25);
  },
  // the first lesson: the breath
  async med1(c, g) {
    const hero = g.player, S = g.npcById.sage, st = SPOT.stone.clone(); st.y = g.terrain.heightAt(st.x, st.z);
    if (hero.mount) hero.mount.dismount(true);
    solo(g, true); clearSpot(g, st);   // he sits there alone: nobody else steps up on the stone
    c.mood('sanctum'); const up = sit(g, hero, st, Math.PI * 1.25);
    if (S) S.placeAt(st.clone().add(V(-3.6, 0, -3.6)), Math.PI * 0.25);
    c.onUpdate = () => { seat(hero, st.y + 0.35); };
    c.orbit(st.clone().setY(st.y + 1), 7, 2.2, 0, 1.2, { dur: 26, fov: 46 });
    hero.char.eyesClosed = 0; await c.wait(1.2); setTimeout(() => { if (hero.char.pose?.kind === 'lotus') hero.char.eyesClosed = 1; }, 1500);
    await c.say(S, 'Close your eyes. In through the nose… slowly. Out… slower.', 'תעצום עיניים. פנימה דרך האף… לאט. החוצה… עוד יותר לאט.');
    breath(g, st); await c.wait(2.2); breath(g, st);
    await c.say(S, 'Your thoughts are birds. Let them land, and let them fly away. Do not chase them.', 'המחשבות שלך הן ציפורים. תן להן לנחות, ותן להן לעוף. אל תרדוף אחריהן.');
    breath(g, st); await c.wait(2.4);
    c.shot(c.rel(hero, 0, 0.9, 1.4), c.head(hero), { fov: 34, to: c.rel(hero, 0, 0.85, 1.0), dur: 7 });
    hero.char.setTattooGlow?.(0.35); g.flash = Math.max(g.flash, 0.15);
    await c.say(S, 'There. Under your ribs. Something warm, turning. Do not grab it. Just say hello.', 'שם. מתחת לצלעות. משהו חם, שמסתובב. אל תתפוס אותו. רק תגיד לו שלום.');
    await c.wait(1.2); hero.char.setTattooGlow?.(0);
    await c.fade(1, 1); c.onUpdate = null; up(); hero.place(st.x - 2, st.z - 2.5, Math.PI * 1.25);
    await c.card('', 'השמש שוקעת ועולה. ארין יושב.', '', 2.4); solo(g, false);
  },
  // the second lesson: the storm on the summit
  async med2(c, g) {
    const hero = g.player, top = SPOT.summit.clone(); top.y = g.terrain.heightAt(top.x, top.z);
    await c.fade(1, 0.6); if (hero.mount) hero.mount.dismount(true); if (hero.flying) hero.land(false);
    // the last stretch, alone: a small figure leaning into the storm, step after step, up to the very top
    const wind = () => { if (Math.random() < 0.7) g.particles.emit({ pos: top.clone().setY(top.y + rand(0, 3)), count: 3, radius: 8, vel: V(rand(-14, -8), rand(-1, 1), rand(-3, 3)), life: [0.4, 0.9], size: [0.05, 0.9], color: 0xe8f0ff, alpha: [0.5, 0], sprite: 'streak' }); };
    c.mood('mystery'); const yaw = 0.5, dir = V(Math.sin(yaw), 0, Math.cos(yaw)), side = V(dir.z, 0, -dir.x), from = top.clone().addScaledVector(dir, -13);
    g.sky.time = 18.9; g.sky.envTimer = 0;   // the last light behind the storm
    let go = 0; const LEN = 12.6;
    hero.place(from.x, from.z, yaw); hero.scripted = true; hero.char.pose = null; hero.scriptSpeed = 1.45;
    c.onUpdate = (dt) => { wind(); go = Math.min(LEN, go + 1.45 * dt); if (go >= LEN) hero.scriptSpeed = 0; hero.pos.x = from.x + dir.x * go; hero.pos.z = from.z + dir.z * go; hero.pos.y = g.terrain.heightAt(hero.pos.x, hero.pos.z); hero.yaw = yaw; };
    const eye = (p, h) => p.setY(g.terrain.heightAt(p.x, p.z) + h);
    c.shot(eye(from.clone().addScaledVector(dir, -6).addScaledVector(side, 2.5), 1.3), eye(top.clone(), 2), { fov: 46, dur: 5, to: eye(from.clone().addScaledVector(dir, -3).addScaledVector(side, 2), 1.5) });
    await c.fade(0, 0.8); await c.wait(3.6); g.sky.flash = 1; g.audio.play('thunder');
    c.shot(eye(top.clone().addScaledVector(dir, 2.6).addScaledVector(side, -1.6), 1.2), eye(from.clone().addScaledVector(dir, 8), 1.4), { fov: 40, dur: 5, lookTo: eye(top.clone(), 1.4) });
    await c.wait(4.2); await c.fade(1, 0.6);
    clearSpot(g, top);
    // he sits down, shuts his eyes, and does not open them until it is over
    hero.scriptSpeed = 0; const up = sit(g, hero, top, yaw);
    c.onUpdate = () => { seat(hero, top.y); hero.char.eyesClosed = 1; wind(); };
    seat(hero, top.y); const near = (x, y, z) => c.rel(hero, x, 0, z).setY(top.y + y);
    c.shot(near(0.9, 0.95, 2.7), near(0, 0.5, 0), { fov: 40, to: near(0.25, 0.9, 1.7), lookTo: near(0, 0.62, 0), dur: 7 });
    await c.fade(0, 0.8); await c.wait(3); breath(g, top);
    c.orbit(top.clone().setY(top.y + 0.7), 5.2, 1.1, 0.9, 1.4, { dur: 24, fov: 46 });
    g.sky.flash = 1; g.audio.play('thunder');
    await c.wait(2);
    await c.say(hero, 'So loud… I can not hear anything except the wind.', 'כל כך רועש… אני לא שומע כלום חוץ מהרוח.');
    g.sky.flash = 1; g.audio.play('thunder'); await c.wait(1.5);
    hero.char.setTattooGlow?.(0.6); c.flash(0.3);
    c.shot(near(0.1, 0.86, 1.35), near(0, 0.78, 0), { fov: 34, to: near(0.05, 0.86, 0.95), lookTo: near(0, 0.82, 0), dur: 12 });
    await c.say({ name: 'קולות', voice: { g: 'f', pitch: 0.85, rate: 0.8, idx: 1 } }, 'We are here. We have always been here. Breathe, and we breathe with you.', 'אנחנו כאן. תמיד היינו כאן. תנשום, ואנחנו נושמים איתך.');
    await c.say({ name: 'קולות', voice: { g: 'm', pitch: 0.75, rate: 0.8, idx: 3 } }, 'A thousand hands, Arin. Never a fist. Always an open hand.', 'אלף ידיים, ארין. אף פעם לא אגרוף. תמיד יד פתוחה.');
    hero.char.setTattooGlow?.(0);
    await c.fade(1, 1.2); c.onUpdate = null; up(); g.sky.setWeather('clear'); g.sky.weatherTimer = 300;
    hero.place(top.x + 3, top.z + 3, 0);
    await c.card('', 'הסערה נרגעת', '', 2);
  },
  // after the last lesson: the Ashen Host climbs the mountain
  async ambush(c, g, saga) {
    const hero = g.player, S = g.npcById.sage, ctr = SPOT.center.clone(); ctr.y = g.terrain.heightAt(ctr.x, ctr.z);
    c.mood('battle'); g.sky.time = 19.4; g.sky.envTimer = 0;
    // the friends stay where they are while the commander talks (they used to rush in and strike him mid-sentence)
    const friends = [g.companion, g.companion2].filter((n) => n?.inParty); for (const n of friends) { n.held = true; n.vel?.set(0, 0, 0); }
    const foes = await saga.path.standSetup(true);
    const cmd = foes[0];
    try {
      if (cmd) {
        Object.assign(cmd, { name: 'המפקד דראב', nameEn: 'Commander Drav', voice: { g: 'm', pitch: 0.8, rate: 0.95, idx: 5 } });
        // a real face in the dusk, not a black shape against the sky: a natural skin tone, and the face lit a little from within
        try { cmd.char.fairSkin?.(0xd8ad8e); SCENES.faceGlow(cmd.char, 0.34); } catch (e) { /* as he is */ }
        // he walks up to Arin, his men behind him
        const to = hero.pos.clone().sub(cmd.pos).setY(0); const d = to.length(); to.normalize();
        const stop = cmd.pos.clone().addScaledVector(to, Math.max(0, d - 4.2)); stop.y = g.terrain.heightAt(stop.x, stop.z);
        cmd.goTo?.(stop); cmd.goalYaw = Math.atan2(to.x, to.z);
        c.shot(cmd.pos.clone().add(V(-9, 5, 9)), cmd.center.clone(), { dur: 6, to: cmd.pos.clone().add(V(-6, 3, 6)) }); await c.wait(1.2);
        await c.say(cmd, 'By order of the Sovereign: the boy comes with us. The old man and his hut can burn.', 'בפקודת הריבון: הילד בא איתנו. הזקן והבקתה שלו יכולים להישרף.');
        await c.wait(1.4);
        c.closeUp(hero); await c.say(hero, 'Nobody is burning anything. Leave this mountain.', 'אף אחד לא שורף כלום. תעזוב את ההר הזה.', { face: 'angry' });
        c.closeUp(cmd); await c.say(cmd, 'Brave words, little monk. A hundred years asleep, and you still think the world listens to children.', 'מילים אמיצות, נזיר קטן. מאה שנה ישנת, ואתה עדיין חושב שהעולם מקשיב לילדים.');
      }
      c.closeUp(S || hero);
      if (S) await c.say(S, 'Arin. Remember the breath. And remember: never for anger.', 'ארין. תזכור את הנשימה. ותזכור: אף פעם לא בשביל כעס.', { face: 'concern' });
      if (cmd) { c.closeUp(cmd); await c.say(cmd, 'Take him!', 'תפסו אותו!', { face: 'angry' }); }
      c.orbit(ctr.clone().setY(ctr.y + 1.5), 22, 9, 0, 1.0, { dur: 6, fov: 55 });
      await c.wait(2.2);
    } finally {
      c.after(() => { for (const n of friends) n.held = false; for (const f of foes) { f.passive = false; f.aggro = true; } g.quests.start('c3_stand'); });
    }
  },
  // too many: the friends call out, the world slows, the button blazes
  async call(c, g, saga) {
    const hero = g.player, M = g.companion, S = g.npcById.sage;
    c.orbit(hero.pos.clone().setY(hero.pos.y + 1.4), 12, 4, hero.yaw, 1.6, { dur: 9, fov: 55 });
    c.mood('battle');
    if (M) await c.say(M, 'Arin! There are too many! They are everywhere!', 'ארין! יש יותר מדי! הם בכל מקום!', { face: 'surprised', anim: null });
    if (S) { c.closeUp(S); await c.say(S, 'Now, child. Not for anger. For them. Let it rise!', 'עכשיו, ילד. לא בשביל כעס. בשבילם. תן לזה לעלות!', { anim: null }); }
    c.after(() => { g.avatarCall = true; g.timeScale = 0.35; g.hud.banner('מצב האווטאר', 'לחץ/י על הכפתור הזוהר — עכשיו! (T)', 4); });
  },
  // the Avatar State: a mountain rises out of the earth and the army is swept off the ledge
  async mountain(c, g, saga) {
    const hero = g.player; g.timeScale = 1; g.avatarCall = false;
    const A = g.avatar; if (A) { A.charge = 100; }
    const at = hero.pos.clone(); at.y = g.terrain.heightAt(at.x, at.z);
    c.mood('epic');
    hero.scripted = true; hero.char.pose = { kind: 'raise', k: 0, dur: 0.6, hold: true };
    // the first time the light comes by choice, and it comes hard: an angry face - the brows down in a deep frown, the mouth
    // set hard with its corners pulled down (it stays like that for the whole of the Avatar State on the mountain)
    const angry = () => { hero.char.browUp = 0; hero.char.browDown = 1; hero.char.smile = -0.9; }; angry();
    // the mountain: a rough cone of rock, rising under him; and rings of stone spears bursting out across the ledge
    const geo = new THREE.ConeGeometry(11, 22, 14, 6, false); const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 10.9) continue; const k = 1 + (Math.random() - 0.5) * 0.35; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, y + (Math.random() - 0.5) * 1.4); }
    geo.computeVertexNormals(); geo.translate(0, -11, 0);
    const mat = g.magic.rockMat || new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 1 });
    const mtn = new THREE.Mesh(geo, mat); mtn.castShadow = true; mtn.receiveShadow = true; mtn.position.set(at.x, at.y - 1, at.z); mtn.scale.set(0.3, 0.05, 0.3); g.scene.add(mtn);
    const spears = []; const sg = new THREE.ConeGeometry(1.4, 7, 6); sg.translate(0, 3.5, 0);
    for (let ring = 0; ring < 3; ring++) { const n = 10 + ring * 4, r = 9 + ring * 8; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + ring * 0.3, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, m = new THREE.Mesh(sg, mat); m.position.set(x, g.terrain.heightAt(x, z) - 7.5, z); m.rotation.set(rand(-0.3, 0.3), rand(0, 6), rand(-0.3, 0.3)); m.scale.setScalar(rand(0.8, 1.5)); m.castShadow = true; g.scene.add(m); spears.push({ m, ring, y0: m.position.y, t: -ring * 0.45 }); } }
    let t = 0, rise = 0, phase = 0, last = performance.now();
    c.onUpdate = () => {   // real time, so the rising keeps pace with the scene's timing even at a low frame rate
      const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now; t += dt; if (phase < 3) angry();
      if (phase === 1) { rise = Math.min(1, rise + dt / 2.6); const e = rise * rise * (3 - 2 * rise); mtn.scale.set(0.3 + e * 0.7, 0.05 + e * 0.95, 0.3 + e * 0.7); mtn.position.y = at.y - 1 + e * 22.5;
        hero.pos.y = at.y + e * 21; c.shake(0.35); if (Math.random() < 0.8) g.particles.emit({ pos: at.clone().add(V(rand(-10, 10), 0.5, rand(-10, 10))), count: 4, radius: 2, vel: V(0, 2, 0), radial: 4, life: [1, 2], size: [1.5, 4], color: 0x9a8a72, alpha: [0.5, 0], sprite: 'dust', drag: 1 }); }
      if (phase >= 2) for (const s of spears) { s.t += dt; const k = Math.min(1, Math.max(0, s.t / 0.35)); s.m.position.y = s.y0 + k * 7.5; }
      if (phase === 3) { rise = Math.max(0, rise - dt / 2.4); const e = rise * rise * (3 - 2 * rise); mtn.scale.set(0.3 + e * 0.7, 0.05 + e * 0.95, 0.3 + e * 0.7); mtn.position.y = at.y - 1 + e * 22.5; hero.pos.y = at.y + e * 21;
        for (const s of spears) s.m.position.y -= dt * 3; }
    };
    c.shot(at.clone().add(V(14, 3, 14)), at.clone().setY(at.y + 2), { dur: 4, fov: 50 });
    await c.wait(0.8);
    g.audio.play('earthHit', at); g.audio.play('earthRise', at); c.flash(0.4); c.shake(1);
    phase = 1;
    c.shot(at.clone().add(V(36, 10, 30)), at.clone().setY(at.y + 10), { to: at.clone().add(V(42, 30, 34)), lookTo: at.clone().setY(at.y + 22), dur: 3.4, fov: 52 });
    await c.say(hero, 'Rise!', 'קום!', { anim: null, hold: 0.1, face: 'angry', boom: true });
    await c.wait(2.6);
    // at the top: he brings his arms down and the earth answers everywhere at once
    hero.char.pose = { kind: 'push', k: 0, dur: 0.6, aim: V(0, -1, 0) };
    phase = 2; g.audio.play('earthHit', at); g.audio.play('earthHit', at); c.flash(0.7); c.shake(1.4);
    const foes = g.enemies.filter((e) => e.alive && (e.tag === 'stand' || e.pos.distanceTo(at) < 60));
    foes.forEach((f, i) => setTimeout(() => { if (!f.alive) return; const dir = f.pos.clone().sub(at).setY(0).normalize(); f.hit(999, 'earth', dir, 16, g.player, { lift: 10 }); g.particles.emit({ pos: f.pos.clone().setY(f.pos.y + 0.5), count: 26, radius: 1, radial: 6, vel: V(0, 6, 0), life: [0.6, 1.2], size: [0.1, 0.3], color: 0x8a7a62, alpha: [1, 1], sprite: 'chip', drag: 0.8 }); }, 200 + Math.min(1400, f.pos.distanceTo(at) * 40) + i * 30));
    c.orbit(at.clone().setY(at.y + 8), 58, 26, 0.8, 1.3, { dur: 6, fov: 56 });
    await c.wait(3.4);
    c.shot(c.rel(hero, 0, 0.3, 2.2), c.head(hero), { fov: 38, dur: 4 });
    await c.wait(1.6);
    await c.narrate('For the first time, the Master of the Four Elements called the light by choice, and the light came.', 'בפעם הראשונה, מאסטר ארבעת היסודות קרא לאור בבחירה, והאור בא.');
    // the mountain sinks back into the ledge, carrying him down
    phase = 3; g.audio.play('earthRise', at);
    c.shot(at.clone().add(V(24, 8, 24)), at.clone().setY(at.y + 6), { dur: 3, fov: 50 });
    await c.wait(2.6);
    c.onUpdate = null; g.scene.remove(mtn); geo.dispose(); for (const s of spears) g.scene.remove(s.m);
    hero.char.pose = null; hero.scripted = false; hero.place(at.x, at.z, hero.yaw); hero.char.browDown = 0; hero.char.smile = 0;
    for (const e of g.enemies) if (e.alive && e.tag === 'stand') e.hit(999, 'earth', V(0, 0, 1), 4, g.player);
    const M = g.companion, N = g.companion2, S = g.npcById.sage;
    M?.placeAt(at.clone().add(V(2.5, 0, 2)), Math.PI); N?.placeAt(at.clone().add(V(-2.5, 0, 2.2)), Math.PI); S?.placeAt(at.clone().add(V(0, 0, 3.2)), Math.PI);
    if (A?.active) A.end();
    c.mood('hope');
  },
};

// ---------------- the director's helper for this chapter ----------------
export class AvatarPath {
  constructor(game, saga) { this.game = game; this.saga = saga; this.t = 0; this.callReady = false; this.wave2 = false; this.boltT = 3; }
  lvl(n) { const f = this.game.state.flags; f.avatarLvl = Math.max(f.avatarLvl || 0, n); }
  // the Sage lives on his ledge (out of sight in the past)
  place() { const S = this.game.npcById.sage; if (!S) return; S.placeAt(SPOT.sage, Math.PI * 0.25); S.home = S.pos.clone(); S.o.x = SPOT.sage.x; S.o.z = SPOT.sage.z; S.o.yaw = Math.PI * 0.25; S.o.stay = true; }
  // the end of Chapter Two leads here (also for saves that finished it before this chapter existed)
  toCh3() {
    const g = this.game; if (g.chapters.index !== 1) return;
    g.chapters.complete(1); g.chapters.set(2); this.place();
    g.saga.scene('sageCall').then(() => { if (!g.quests.started('c3_call')) g.quests.start('c3_call'); });
  }
  resume() {
    const g = this.game, Q = g.quests;
    if (!Q.started('c3_call')) Q.start('c3_call');
    else if (Q.done('c3_call') && !Q.started('c3_l1')) Q.start('c3_l1');
    else if (Q.done('c3_l1') && !Q.started('c3_l2')) Q.start('c3_l2');
    else if (Q.done('c3_l2') && !Q.started('c3_l3')) Q.start('c3_l3');
    else if (Q.done('c3_l3') && !Q.started('c3_l4')) Q.start('c3_l4');
    else if (Q.done('c3_l4') && !Q.started('c3_stand')) g.saga.scene('ambush');
    else if (Q.done('c3_stand') && !g.flag('avatarMaster')) this.finale();
  }
  respawn() { const p = SPOT.center.clone(); return p; }
  // the shadows of fear (the third lesson): dark, silent copies of the soldiers of that night
  async shades() {
    const g = this.game, left = 4 - (g.quests.is('c3_l3', 1) ? (g.quests.state.c3_l3.n || 0) : 0);
    if (left <= 0 || g.enemies.some((e) => e.alive && e.tag === 'shade')) return;
    for (let i = 0; i < left; i++) {
      const a = i / left * Math.PI * 2, p = SPOT.stone.clone().add(V(Math.cos(a) * 9, 0, Math.sin(a) * 9));
      const s = await Soldier.create(g, p, { tag: 'shade', hp: 55, dmg: 7, shirt: 0x0c0c12, pants: 0x060608, yaw: a + Math.PI, mask: true });
      s.char.root.traverse((m) => { if (m.isMesh && m.material && !m.material._shade) { const mm = m.material.clone(); mm.color?.multiplyScalar(0.25); mm.emissive?.setHex(0x101830); mm._shade = true; m.material = mm; } });
      s.shade = true; s.aggro = true; g.enemies.push(s); this.saga.soldiers.push(s);
      g.particles.emit({ pos: p.clone().setY(g.terrain.heightAt(p.x, p.z) + 1), count: 40, radius: 1, radial: 2, life: [0.8, 1.4], size: [0.6, 1.6], color: 0x0a0a14, alpha: [0.8, 0], sprite: 'dust', drag: 1 });
    }
  }
  // the Ashen Host on the ledge: a first company, then a second climbing over the edge
  async standSetup(first) {
    const g = this.game, Q = g.quests, out = [];
    if (Q.done('c3_stand') || g.enemies.some((e) => e.alive && e.tag === 'stand')) return out;
    const n = LITE ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rand(-0.2, 0.2), r = rand(16, 22), p = SPOT.center.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
      const off = i === 0;
      const s = await Soldier.create(g, p, { tag: 'stand', passive: !!first, hp: off ? 160 : 80, dmg: 9, yaw: a + Math.PI, cape: off ? 0x1a0c0a : undefined, capeLen: 1.1 });
      try { dress(s.char, 'fire', off ? 'officer' : 'soldier'); } catch (e) { /* plain uniform */ }
      if (!first) s.aggro = true;
      g.enemies.push(s); this.saga.soldiers.push(s); out.push(s);
    }
    this.t = 0; this.wave2 = false; this.callReady = Q.is('c3_stand', 1);
    if (Q.is('c3_stand', 1)) { g.avatarCall = true; g.timeScale = 0.35; }
    return out;
  }
  async _wave2() {
    const g = this.game; this.wave2 = true; const n = LITE ? 4 : 7;
    g.hud.toast('⚠️ עוד חיילים מטפסים על המדף!'); g.audio.play('gong', SPOT.center);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + 0.3, p = SPOT.center.clone().add(V(Math.cos(a) * 30, 0, Math.sin(a) * 30));
      const s = await Soldier.create(g, p, { tag: 'stand', hp: 80, dmg: 9, yaw: a + Math.PI });
      try { dress(s.char, 'fire', 'soldier'); } catch (e) { /* */ }
      s.aggro = true; g.enemies.push(s); this.saga.soldiers.push(s);
    }
    const M = g.companion; if (M?.barkCD !== undefined) { M.barkCD = 0; } M?.say?.(['Behind you! More of them, over the edge!', 'מאחוריך! עוד מהם, מעל הקצה!'], true);
  }
  update(dt) {
    const g = this.game, Q = g.quests, pl = g.player;
    // the shades leave a trail of darkness
    for (const e of g.enemies) if (e.shade && e.alive && Math.random() < 0.3) g.particles.emit({ pos: e.pos.clone().setY(e.pos.y + rand(0.3, 1.6)), count: 1, radius: 0.4, vel: V(0, 0.6, 0), life: [0.5, 1], size: [0.4, 0.9], color: 0x05050a, alpha: [0.6, 0], sprite: 'dust' });
    if (Q.is('c3_stand', 0) && !g.cinema.active) {
      this.t += dt; const kills = this.saga.soldiers.filter((s) => s.tag === 'stand' && !s.alive).length;
      if (!this.wave2 && (this.t > 12 || kills >= 2)) this._wave2();
      if (this.wave2 && !this.callReady && (this.t > 30 || kills >= 5 || pl.hp < pl.maxHp * 0.45)) { this.callReady = true; this.saga.scene('call'); }
      // archers on the cliff above the ledge
      this.boltT -= dt; if (this.boltT < 0) { this.boltT = rand(2, 3.4); const a = rand(0, 6.28), from = SPOT.center.clone().add(V(Math.cos(a) * 34, 0, Math.sin(a) * 34)); from.y = g.terrain.heightAt(from.x, from.z) + 6; fireBolt(g, from, pl.pos.clone().add(V(rand(-2, 2), 1, rand(-2, 2))).sub(from).normalize(), 6, null, 24, { life: 5 }); }
    }
    // while the world waits for the Avatar State, nothing can strike him down
    if (Q.is('c3_stand', 1)) { pl.iframes = Math.max(pl.iframes || 0, 0.2); if (pl.hp < pl.maxHp * 0.3) pl.hp = pl.maxHp * 0.3; }
    if (Q.is('c3_stand', 0) && pl.hp < pl.maxHp * 0.2) pl.hp = pl.maxHp * 0.2;   // (the call comes first)
  }
  finale() {
    const g = this.game; g.flag('avatarMaster', 1); this.lvl(4); g.avatarCall = false; g.timeScale = 1;
    g.chapters.complete(2);
    g.saga.scene('ch3End');
  }
}
AP_SCENES.ch3End = async (c, g) => {
  c.mood('hope');
  const ctr = SPOT.center.clone(); ctr.y = g.terrain.heightAt(ctr.x, ctr.z);
  c.shot(ctr.clone().add(V(-60, 30, 50)), ctr.clone().setY(ctr.y + 20), { to: ctr.clone().add(V(-120, 70, 90)), lookTo: SPOT.summit.clone(), dur: 12, fov: 50 });
  await c.narrate('The light had a teacher now, and the boy had a choice. Far to the east, in a palace of black stone, the Sovereign heard that a mountain had risen in a single night.', 'עכשיו היה לאור מורה, ולילד הייתה בחירה. רחוק במזרח, בארמון של אבן שחורה, הריבון שמע שהר קם בלילה אחד.');
  await c.fade(1, 1.2);
  await c.card('סוף פרק 3', 'מצב האווטאר נשלט', 'מעכשיו הוא יתעורר כשהסכנה באמת גדולה', 5);
  c.after(() => { g.save.auto(); setTimeout(() => g.saga.ch4.toCh4(), 2500); });
};
