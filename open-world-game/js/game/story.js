// The story: your life, from a night on the street to a billion. Six chapters of missions told with cut scenes
// (black bars, a two-shot camera, real people talking), objectives on the GPS, timed challenges, choices that change
// your money, your reputation and the missions that follow - plus random encounters on the street.
// Missions open with your life level (life.js): the story never runs ahead of you.
// Every person, company and crime here is fictional; the crime-story missions are optional branches.
import * as THREE from 'three';
import * as WG from '../world/worldGen.js';
import { fmt } from './economy.js';

// ------------------------------------------------------------------ the people in your story
export const CAST = {
  me: { name: 'אני' },
  shaul: { name: 'שאול', role: 'ותיק הרחוב, ישן בכיכר כבר שנים', av: 'Male_Adult_02' },
  jamil: { name: 'ג׳מיל', role: 'בעל "פלאפל הכיכר"', av: 'Male_Adult_10' },
  miriam: { name: 'מרים', role: 'גברת מבוגרת מהשכונה', av: 'Female_Adult_09' },
  avi: { name: 'אבי', role: 'מנהל משמרת במחסני הנמל', av: 'Male_Adult_12' },
  kobi: { name: 'קובי', role: 'עובד במחסן', av: 'Male_Adult_08' },
  dana: { name: 'דנה לוי', role: 'מנהלת גיוס, מגדל העסקים', av: 'Business_Female_02' },
  rafael: { name: 'רפאל אזולאי', role: 'משקיע ותיק, איש נדל״ן', av: 'Business_Male_02' },
  victor: { name: 'ויקטור מרקוביץ', role: 'בעלי "מרקוביץ אחזקות" — המתחרה', av: 'Male_Adult_03' },
  tal: { name: 'טל', role: 'נציגת ועד הדיירים', av: 'Female_Adult_04' },
  sterling: { name: 'מייקל סטרלינג', role: 'משקיע מחו״ל', av: 'Business_Male_01' },
  narrator: { name: '' },
};

// ------------------------------------------------------------------ places (real spots in the city)
const doorOut = (b, k = 2.2) => { const dx = b.door.x - b.x, dz = b.door.z - b.z, L = Math.hypot(dx, dz) || 1; return { x: b.door.x + dx / L * k, z: b.door.z + dz / L * k }; };
const _signCache = {};
function signDoor(sign, nx = 550, nz = 545) {
  if (_signCache[sign]) return _signCache[sign];
  let best = null, bd = Infinity;
  for (let i = 0; i < 10; i++) for (let j = 0; j < 20; j++) { let c; try { c = WG.cellData(i, j); } catch { continue; } for (const b of c.buildings) if (b.sign === sign) { const d = Math.hypot(b.x - nx, b.z - nz); if (d < bd) { bd = d; best = b; } } }
  return (_signCache[sign] = best ? doorOut(best) : { x: nx, z: nz });
}
const P = {
  plaza: () => ({ x: 532, z: 552 }),
  park: () => ({ x: 640, z: 742 }),
  falafel: () => signDoor('פלאפל הכיכר', 721, 640),
  pharmacy: () => signDoor('פארם העיר', 150, 480),
  warehouse: () => signDoor('מחסני הנמל', 32, 750),
  port: () => signDoor('מחסני הנמל', 132, 850),
  tower: (g) => g.life.offices?.[0]?.door || { x: 600, z: 380 },
  marina: () => signDoor('בית קפה החוף', 981, 741),
  cityhall: () => ({ x: 550, z: 512 }),
  pier: () => ({ x: 1046, z: 262 }),
  villa: (g) => g.life.home('villa')?.door || { x: 850, z: 822 },
  rental: (g) => g.life.rentals?.[0]?.door || { x: 150, z: 330 },
  dealer: (g) => g.life.biz?.find((b) => b.id === 'dealer')?.door || { x: 875, z: 340 },
};
const away = (pt, d, a) => ({ x: pt.x + Math.cos(a) * d, z: pt.z + Math.sin(a) * d });

// ------------------------------------------------------------------ the campaign
// step kinds: talk (cut scene + choices), goto, work (stay and work), cond (do something in your life), escort,
// drive (a vehicle to a place), hours (be there at a time). A choice may jump to a label (go) and change things (fx).
const L = (who, text) => [who, text];
export const CHAPTERS = ['פרק 1 — מאפס', 'פרק 2 — העבודות הראשונות', 'פרק 3 — ההצלחה הראשונה', 'פרק 4 — משחק גדול', 'פרק 5 — בונים אימפריה', 'פרק 6 — חיי היוקרה'];
export const MAIN = [
  // ---------------- chapter 1
  { id: 'night', ch: 0, title: 'הלילה הראשון', giver: 'shaul', at: P.plaza, reward: { money: 0, rep: 2 },
    steps: [
      { talk: [L('shaul', 'אתה חדש פה, נכון? רואים את זה על הפנים. אני שאול. ישן בכיכר הזאת כבר שש שנים.'), L('me', 'יש לי אלף שקל בכיס וזהו. בלי בית, בלי עבודה.'), L('shaul', 'אלף שקל זה התחלה. תשמור עליהם קרוב לגוף — בלילה פה גונבים.'), L('shaul', 'קודם כול תאכל משהו. בטן ריקה לא מוצאת עבודה.')],
        choices: [{ t: 'תודה, שאול. אני אסתדר.', fx: (S) => S.rep(1) }, { t: 'אני לא צריך עצות מאף אחד.', fx: (S) => { S.flag('cold'); S.rep(-2); } }] },
      { cond: 'קנה משהו לאכול ואכול אותו (פלאפל, פיצה, מכולת — ואז "ציוד")', ok: (g) => g.econ.log.some((x) => /פלאפל|פיצה|קפה|כריך|אוכל|גלידה|מכולת|בורגר|סושי/.test(x.what)) || g.life.s.hunger > 88, target: P.falafel },
      { cond: 'לילה: מצא ספסל בפארק העירוני ולך לישון עליו', ok: (g, S) => S.slept(), target: P.park },
      { talk: [L('narrator', 'בוקר. הגב כואב, הרוח קרה. אבל אתה עדיין כאן.'), L('narrator', 'שאול השאיר לך פתק: "ג׳מיל מהפלאפל צריך מישהו לשטוף כלים. תגיד שאני שלחתי."')] },
    ], next: 'dishes' },
  { id: 'dishes', ch: 0, title: 'שוטף כלים', giver: 'jamil', at: P.falafel, reward: { money: 350, rep: 3 },
    steps: [
      { talk: [L('jamil', 'שאול שלח אותך? הוא איש טוב. אצלי עובדים קשה, אין הנחות.'), L('jamil', 'שלוש שעות במטבח. תשטוף, תנקה, תוציא זבל. בסוף היום — 350 שקל ביד.'), L('me', 'מתי מתחילים?'), L('jamil', 'אתמול.')] },
      { work: 'עבוד במטבח של הפלאפל — הישאר בפנים עד שהמשמרת נגמרת', at: P.falafel, r: 9, secs: 40 },
      { talk: [L('jamil', 'לא רע בכלל. רוב החבר׳ה בורחים אחרי שעה.'), L('jamil', 'יש לי משלוח דחוף והשליח לא הגיע. 3 דקות, ברגל. מסוגל?')],
        choices: [{ t: 'תן לי את השקית.' }, { t: 'אני גמור, אולי מחר.', go: 'tired', fx: (S) => S.rep(-1) }] },
      { goto: 'רוץ עם המשלוח לבניין המגורים — לפני שהאוכל מתקרר', to: (g) => away(P.falafel(), 120, 2.2), r: 5, time: 180, foot: true, failTo: 2 },
      { talk: [L('narrator', 'הלקוח פותח את הדלת, נותן לך 200 שקל על משלוח של 140. "תשאיר את העודף," הוא אומר — ואז מבין שהתבלבל ונתן שטר כפול.')],
        choices: [{ t: 'להחזיר לו את השטר הנוסף', fx: (S) => { S.rep(4); S.flag('honest'); S.say('הלקוח: "אין הרבה כמוך. תגיד לג׳מיל שאני מזמין רק דרכך."'); } }, { t: 'לשמור את הכסף (+₪100)', fx: (S, g) => { g.econ.earn(100, 'עודף ששמרת'); S.rep(-4); S.flag('kept'); } }] },
      { label: 'tired' },
    ], next: 'miriam' },
  // ---------------- chapter 2
  { id: 'miriam', ch: 1, title: 'הגברת עם התיק', giver: 'miriam', at: (g) => away(P.plaza(), 40, 0.8), reward: { money: 120, rep: 5 },
    steps: [
      { talk: [L('miriam', 'סליחה, צעיר... הרגל שלי לא מחזיקה היום, ואני צריכה תרופות מבית המרקחת.'), L('miriam', 'אתה יכול ללוות אותי? אני לא מכירה כבר את הרחובות כמו פעם.')],
        choices: [{ t: 'בטח, בואי איתי.' }, { t: 'אין לי זמן, סליחה.', go: 'left', fx: (S) => S.rep(-3) }] },
      { escort: 'לווה את מרים לבית המרקחת "פארם העיר" (היא הולכת אחריך — לאט)', to: P.pharmacy, r: 4 },
      { talk: [L('miriam', 'בזכותך הגעתי. איך קוראים לך? ...יפה. יש לי בן, ירון — יש לו כמה דירות בעיר.'), L('miriam', 'אני אגיד לו שיש בחור הגון שמחפש דירה. הוא לא ייקח ממך פיקדון.')], fx: (S) => S.flag('landlord') },
      { label: 'left' },
    ], next: 'warehouse' },
  { id: 'warehouse', ch: 1, title: 'משמרת לילה בנמל', giver: 'avi', at: P.warehouse, reward: { money: 900, rep: 2 },
    steps: [
      { talk: [L('avi', 'אתה הבחור ששאול סיפר עליו? יש לי משמרת לילה. פריקת מכולות. 900 שקל.'), L('avi', 'רק דבר אחד: מה שקורה במחסן נשאר במחסן. מבין?')] },
      { work: 'פרוק סחורה במחסני הנמל — הישאר באזור המחסן', at: P.warehouse, r: 14, secs: 45 },
      { talk: [L('kobi', 'פססט. חדש. ארגז אחד של טלפונים "נפל" מהמשאית. 500 שקל לכל אחד מאיתנו. אבי לא יודע.'), L('me', '...')],
        choices: [
          { t: 'לספר לאבי', fx: (S) => { S.rep(6); S.flag('reportedKobi'); S.say('אבי: "תודה. קובי עף מחר. ואתה — יש לך עתיד אצלי."'); } },
          { t: 'לשתוק ולקחת את ה־500', fx: (S, g) => { g.econ.earn(500, 'ארגז שנפל'); S.rep(-6); S.flag('tookBox'); } },
          { t: 'לשתוק, לא לקחת', fx: (S) => S.rep(1) },
        ] },
    ], next: 'home1' },
  { id: 'home1', ch: 1, title: 'קורת גג', giver: 'shaul', at: P.plaza, reward: { money: 0, rep: 3 },
    steps: [
      { talk: [L('shaul', 'שמעתי שאתה עובד. יפה. עכשיו תקשיב לזקן: אל תישאר על הספסל אפילו יום אחד יותר ממה שצריך.'), L('shaul', 'תחסוך, תשכור חדר. הרחוב אוכל אנשים.')] },
      { cond: 'שכור את דירת החדר (💼 ← בתים) — או קנה דירה', ok: (g) => g.life.hasHome(), target: (g) => g.life.home('studio')?.door || P.plaza() },
      { talk: [L('narrator', 'מפתח. דלת שננעלת. מיטה. מקלחת חמה ראשונה מזה חודשים.'), L('narrator', 'אתה מניח את אלף השקלים של הימים ההם בתוך מגירה. משהו השתנה.')] },
    ], next: 'interview' },
  // ---------------- chapter 3
  { id: 'interview', ch: 2, req: 2, title: 'הראיון', giver: 'dana', at: P.tower, reward: { money: 2500, rep: 3 },
    steps: [
      { talk: [L('narrator', 'הודעה בטלפון: "דנה לוי, מגדל העסקים. קיבלנו המלצה עליך. ראיון מחר, 9:00. תבוא מסודר."')] },
      { cond: 'קנה תלבושת טובה יותר בחנות בגדים (לא הבגדים מהרחוב) ולבש אותה', ok: (g) => { const id = g.chars?.active || 'miguel', o = g.econ.outfits?.[id]; return !!o && o !== 'Male_Adult_14'; }, target: () => signDoor('חנות בגדים', 440, 450) },
      { hours: 'הגע למגדל העסקים בין 8:00 ל־12:00', to: P.tower, from: 8, until: 12 },
      { talk: [L('dana', 'שב. אני אהיה ישירה: אין לך תואר, אין לך ניסיון במשרד. למה שאקח דווקא אותך?')],
        choices: [
          { t: 'כי ישנתי ברחוב לפני חודשיים, ואני לא חוזר לשם.', fx: (S) => { S.rep(3); S.flag('honestInterview'); S.say('דנה: "...זאת התשובה הכי טובה ששמעתי השבוע."'); } },
          { t: 'כי אני הכי טוב שתמצאי.', fx: (S) => S.say('דנה: "נראה." היא רושמת משהו.') },
          { t: 'אני יכול להביא לך לקוחות מהרחוב — אני מכיר את כולם.', fx: (S) => { S.flag('streetNetwork'); S.say('דנה: "מעניין. רשת קשרים שווה כסף."'); } },
        ] },
      { talk: [L('dana', 'בסדר. תקופת ניסיון: אתה שליח המסמכים החשובים של המשרד. מזה מתחילים.')] },
    ], next: 'firstcar' },
  { id: 'firstcar', ch: 2, req: 2, title: 'מסמכים בזמן', giver: 'dana', at: P.tower, reward: { money: 3500, rep: 4 },
    steps: [
      { talk: [L('dana', 'יש חוזה שחייב להגיע לנמל לפני שהספינה יוצאת. ברגל לא תספיק.'), L('dana', 'יש לך רכב? אם לא — זה הזמן לקנות אחד. אפילו משהו קטן.')] },
      { cond: 'קנה רכב ראשון בסוכנות הרכב (גם אופנוע או אופניים זה רכב)', ok: (g) => g.econ.ownedCars.length > 0, target: P.dealer },
      { goto: 'קח את המעטפה ממגדל העסקים', to: P.tower, r: 6, foot: true },
      { goto: 'סע לנמל — 2:30 דקות עד שהספינה יוצאת!', to: P.port, r: 9, time: 150, failTo: 2 },
      { talk: [L('narrator', 'החותמת נלחצת על החוזה שלוש שניות לפני שהצופר של הספינה נשמע. דנה מתקשרת: "ידעתי שאפשר לסמוך עליך."')] },
    ], next: 'mentor' },
  { id: 'mentor', ch: 2, req: 2, title: 'המשקיע', giver: 'rafael', at: P.marina, reward: { money: 0, rep: 3 },
    steps: [
      { talk: [L('rafael', 'דנה סיפרה לי עליך. מהרחוב לשליח של מגדל העסקים בחודשיים? אני אוהב סיפורים כאלה.'), L('rafael', 'אני רפאל. קניתי את הבניין הראשון שלי עם כסף של חתונה. היום יש לי עשרים.'), L('rafael', 'רוצה עצה? משכורת לא עושה אותך עשיר. בעלות עושה.')],
        choices: [
          { t: 'למד אותי.', fx: (S) => { S.flag('mentor'); S.rep(2); } },
          { t: 'למה שתעזור לי? מה יוצא לך?', fx: (S) => { S.flag('suspicious'); S.say('רפאל מחייך: "חכם. תמיד תשאל את זה."'); } },
        ] },
      { talk: [L('rafael', 'שיעור ראשון: תחסוך 100 אלף. עם זה אפשר לקנות עסק קטן שמכניס כסף גם כשאתה ישן.')] },
      { cond: 'הגע לרמה 3 — רכב ושווי נקי של ₪100,000 (עבודה, חיסכון, בנק)', ok: (g) => g.life.level() >= 3, target: P.marina },
    ], next: 'deal' },
  // ---------------- chapter 4
  { id: 'deal', ch: 3, req: 3, title: 'המשא ומתן', giver: 'rafael', at: P.marina, reward: { money: 0, rep: 3 },
    steps: [
      { talk: [L('rafael', 'בעל "קפה גלים" רוצה לצאת לפנסיה. העסק מכניס יפה. אבל יש בעיה — עוד מישהו רוצה אותו.'), L('rafael', 'ויקטור מרקוביץ. "מרקוביץ אחזקות". הוא קונה כל מה שזז בעיר. תיזהר ממנו.')] },
      { goto: 'סע לפגישה עם הבעלים ב"קפה גלים"', to: (g) => g.life.biz?.find((b) => b.id === 'cafe')?.door || P.plaza(), r: 5 },
      { talk: [L('victor', 'אה, הנה הילד מהרחוב. שמעתי עליך.'), L('victor', 'אני מציע לבעלים 25 אלף במזומן, עכשיו. אתה יכול להציע יותר? אני לא חושב.')],
        choices: [
          { t: 'להציע 20 אלף + להשאיר את העובדים', fx: (S) => { S.flag('cafeDeal'); S.rep(4); S.say('הבעלים: "העובדים שלי הם המשפחה שלי. העסק שלך — ב־9,000 בלבד, תעביר כשתוכל."'); } },
          { t: 'להתחרות במחיר — 30 אלף', fx: (S) => { S.flag('cafeExpensive'); S.say('ויקטור: "אתה תצטער על זה." הבעלים: "30? סגרנו."'); } },
          { t: 'לוותר הפעם', fx: (S) => { S.flag('victorCafe'); S.rep(-1); S.say('ויקטור לוחץ ידיים עם הבעלים ומחייך אליך: "בפעם הבאה."'); } },
        ] },
      { cond: 'קנה עסק ראשון (קפה גלים או כל עסק אחר — בדלת שלו)', ok: (g) => Object.keys(g.life.s.biz).length > 0, target: (g) => g.life.biz?.find((b) => b.id === 'cafe')?.door || P.plaza() },
    ], next: 'shipment' },
  { id: 'shipment', ch: 3, req: 3, title: 'המשלוח שנעלם', giver: 'avi', at: P.warehouse, reward: { money: 15000, rep: 4 },
    steps: [
      { talk: [L('avi', 'בעיה. משאית עם הסחורה לעסק שלך יצאה מהנמל — והנהג נעלם.'), L('avi', 'ראו אותה חונה ליד המחסנים במזרח. אנשים של מרקוביץ. יש לך 4 דקות לפני שהם מעבירים אותה.')],
        choices: [
          { t: 'להתקשר למשטרה ולחכות', go: 'police', fx: (S) => S.rep(2) },
          { t: 'ללכת לקחת אותה בחזרה בעצמי', fx: (S) => S.flag('tookTruck') },
        ] },
      { drive: 'היכנס למסחרית הגנובה ליד המחסנים', spawn: 'van', at: P.port, time: 240, failTo: 1 },
      { goto: 'החזר את המסחרית למחסני הנמל — לפני שהם מבינים', to: P.warehouse, r: 12, inSpawned: true, time: 200, failTo: 1 },
      { talk: [L('avi', 'משוגע. אבל זה עבד. הסחורה במקום.'), L('narrator', 'ויקטור מרקוביץ מגלה מי לקח את המשאית תוך שעה. הטלפון שלך מצלצל ממספר חסום.')], go: 'end' },
      { label: 'police' },
      { hours: 'חכה לטלפון מהמשטרה — ליד מחסני הנמל, עד שתחשיך (אחרי 18:00)', to: P.warehouse, from: 18, until: 24 },
      { talk: [L('narrator', 'המשטרה מוצאת את המשאית, חצי ריקה. הביטוח מכסה את רוב הנזק.'), L('avi', 'החוק לצידך. אבל מרקוביץ לא ישכח שנגעת בו.')] },
      { label: 'end' },
    ], next: 'twist' },
  { id: 'twist', ch: 3, req: 3, title: 'הבגידה', giver: 'dana', at: P.tower, reward: { money: 0, rep: 0 },
    steps: [
      { talk: [L('dana', 'אני צריכה להראות לך משהו. אסור שזה ייצא מהחדר.'), L('dana', 'חוזה. רפאל אזולאי שותף סודי של מרקוביץ אחזקות. כל מה שסיפרת לו — מרקוביץ יודע.'), L('me', 'הוא לימד אותי הכול...'), L('dana', 'הוא לימד אותך כדי לדעת מה אתה עומד לעשות.')] },
      { goto: 'סע אל רפאל במרינה', to: P.marina, r: 5 },
      { talk: [L('rafael', 'דנה סיפרה לך, הא? ...כן. אני עובד עם ויקטור. ככה שורדים בעיר הזאת.'), L('rafael', 'אבל אני אוהב אותך, ילד. תן לי לצאת בשקט ואני אמכור לך את המניות שלי בחברת ההייטק בחצי מחיר.')],
        choices: [
          { t: 'לקבל — ולשתוק', fx: (S) => { S.flag('rafaelShares'); S.rep(-2); S.say('רפאל: "עסקים זה עסקים."'); } },
          { t: 'לחשוף אותו בפני כל המשקיעים בעיר', fx: (S) => { S.flag('exposedRafael'); S.rep(8); S.say('הסיפור בכל העיתונים. כולם רוצים לעבוד עם "הבחור הישר".'); } },
        ] },
    ], next: 'night_meet' },
  { id: 'night_meet', ch: 3, req: 3, title: 'פגישה על המזח', giver: 'victor', at: P.pier, hoursOnly: [21, 3], reward: { money: 0, rep: 0 },
    steps: [
      { talk: [L('victor', 'אתה בא לבד. יפה. אני מכבד אומץ.'), L('victor', 'בוא נדבר כמו גברים. אתה מפריע לי. אני מציע לך 400 אלף — ותעזוב את העסקים לי.'), L('victor', 'או שתמשיך... ואז כל עסק שלך יפגוש בעיות. ספקים, ביקורות, שריפות קטנות. מבין?')],
        choices: [
          { t: 'לקחת את ה־400 אלף (ולמכור את העסקים)', fx: (S, g) => { for (const id of Object.keys(g.life.s.biz)) delete g.life.s.biz[id]; g.econ.earn(400000, 'עסקה עם מרקוביץ'); S.flag('soldOut'); S.rep(-5); } },
          { t: 'לסרב: "תראה אותי מנצח אותך — ביושר."', fx: (S) => { S.flag('war'); S.rep(5); } },
          { t: 'להקליט אותו בסתר ולהעביר למשטרה', fx: (S) => { S.flag('recorded'); S.flag('war'); S.rep(3); S.say('ההקלטה נשמרת בטלפון. ויקטור לא יודע — עדיין.'); } },
        ] },
      { talk: [L('narrator', 'הוא הולך. הים שחור. בפעם הראשונה אתה מבין: זאת כבר לא הישרדות. זה משחק גדול.')] },
    ], next: 'tower' },
  // ---------------- chapter 5
  { id: 'tower', ch: 4, req: 3, title: 'ועד הדיירים', giver: 'tal', at: P.rental, reward: { money: 20000, rep: 4 },
    steps: [
      { talk: [L('tal', 'אתה המשקיע שרוצה לקנות דירות בבניין שלנו? אני טל, מהוועד.'), L('tal', 'הבעלים הקודם לא תיקן כלום שנים. המעלית תקועה, הגג דולף.')],
        choices: [{ t: 'אני אתקן הכול — דיירים מרוצים משלמים בזמן', fx: (S) => { S.flag('goodLandlord'); S.rep(4); } }, { t: 'אני משקיע, לא שיפוצניק', fx: (S) => S.rep(-3) }] },
      { cond: 'קנה דירה להשקעה בבניין (💼 ← השקעות)', ok: (g) => Object.values(g.life.s.rent).some((k) => k > 0), target: P.rental },
      { talk: [L('tal', 'הדיירים כבר מדברים עליך. מישהו אמר שהיית פעם ישן ברחוב — זה נכון?')] },
    ], next: 'investors' },
  { id: 'investors', ch: 4, req: 4, title: 'המשקיעים מחו״ל', giver: 'sterling', at: P.cityhall, reward: { money: 0, rep: 5 },
    steps: [
      { talk: [L('sterling', 'בעירייה אמרו לי לדבר איתך. אנחנו קרן השקעות. מחפשים שותף מקומי לפרויקט מלונאות בעיר.'), L('sterling', 'יש לך 10 דקות לשכנע אותי שאתה האיש.')],
        choices: [
          { t: 'להציג מספרים: הכנסה, נכסים, צמיחה', fx: (S, g) => { if (g.life.dailyIncome() > 20000) { g.econ.earn(2000000, 'השקעה מקרן סטרלינג'); S.flag('sterling'); S.say('סטרלינג: "המספרים מדברים. 2 מיליון — לשותפות שלנו."'); } else S.say('סטרלינג: "תחזור כשההכנסות יהיו גדולות יותר."'); } },
          { t: 'לספר את הסיפור שלך — מהספסל בכיכר', fx: (S, g) => { if (S.repV() >= 15) { g.econ.earn(1500000, 'השקעה מקרן סטרלינג'); S.flag('sterling'); S.say('סטרלינג שותק רגע. "אנשים משקיעים באנשים. 1.5 מיליון."'); } else S.say('סטרלינג: "סיפור יפה. אבל אני לא מכיר אותך מספיק."'); } },
        ] },
      { cond: 'קנה מגדל והפוך אותו למלון (💼 ← השקעות ← מלונות)', ok: (g) => Object.keys(g.life.s.hotels).length > 0, target: P.cityhall },
    ], next: 'fall' },
  { id: 'fall', ch: 4, req: 4, title: 'נפילת מרקוביץ', giver: 'dana', at: P.tower, reward: { money: 0, rep: 6 },
    steps: [
      { talk: [L('dana', 'חדשות: מרקוביץ אחזקות קורסת. חובות, חקירות. ויקטור מוכר את חברת ההובלות שלו — מהר ובזול.'), L('dana', 'אם תקנה — כל הנמל שלך. אם לא — מישהו אחר יקנה.')],
        choices: [
          { t: 'לקנות את חברת ההובלות בחצי מחיר', fx: (S) => S.flag('buyLogistics') },
          { t: 'לא לגעת בשום דבר של ויקטור', fx: (S) => S.rep(2) },
        ] },
      { talk: [L('narrator', 'ויקטור מתקשר בפעם האחרונה: "ניצחת, ילד. תהנה מזה כל עוד אתה יכול."')] },
    ], next: 'mansion' },
  // ---------------- chapter 6
  { id: 'mansion', ch: 5, req: 4, title: 'הבית על החוף', giver: 'shaul', at: P.plaza, reward: { money: 0, rep: 5 },
    steps: [
      { talk: [L('shaul', 'תראה אותך. חליפה, נהג... אני עוד זוכר את הבחור עם האלף שקל.'), L('me', 'אני לא שכחתי אותך, שאול. יש לך מקום אצלי. תמיד.')] },
      { cond: 'קנה את וילת החוף', ok: (g) => g.life.ownsVilla(), target: P.villa },
      { goto: 'סע לווילה — שאול מחכה לך שם', to: P.villa, r: 6 },
      { talk: [L('shaul', 'בריכה. אני... אף פעם לא האמנתי שאכנס לבית כזה.'), L('shaul', 'תזכור את הספסל, ילד. מי שזוכר מאיפה בא — לא נופל.')], fx: (S) => S.flag('shaulHome') },
    ], next: 'billion' },
  { id: 'billion', ch: 5, req: 5, title: 'מיליארד', giver: 'dana', at: P.cityhall, reward: { money: 0, rep: 10 },
    steps: [
      { talk: [L('dana', 'העירייה רוצה לתת לך את אות "יקיר העיר". טקס הערב, בכיכר.'), L('dana', 'אגב, הנהג שלך מחכה. אל תאחר.')] },
      { hours: 'הגע לכיכר העירייה בערב (19:00–23:00)', to: P.cityhall, from: 19, until: 23 },
      { talk: [L('narrator', 'אותה כיכר. אותו ספסל. רק שהפעם אלף אנשים מוחאים לך כפיים.'), L('narrator', 'מהרחוב — למיליארד. הסיפור שלך עוד לא נגמר. הוא רק התחיל.')] },
    ], next: null },
];

// random encounters on the street (one at a time, never during a timed objective)
const SIDE = [
  { id: 'wallet', title: 'הארנק', av: 'Male_Adult_09', lines: [L('narrator', 'על המדרכה — ארנק. 300 שקל ותעודת זהות. הבעלים בטח לא הרחיק.')],
    choices: [{ t: 'לחפש את הבעלים', fx: (S, g, E) => E.find() }, { t: 'לשמור את הכסף (+₪300)', fx: (S, g) => { g.econ.earn(300, 'ארנק שמצאת'); S.rep(-3); } }],
    find: [L('who', 'הארנק שלי! חיפשתי אותו בכל מקום. קח, מגיע לך.')], findFx: (S, g) => { g.econ.earn(150, 'פרס על ארנק'); S.rep(4); } },
  { id: 'bus', title: 'כרטיס לאוטובוס', av: 'Female_Adult_06', lines: [L('who', 'סליחה... הארנק שלי נגנב ואני צריכה להגיע לבית חולים. יש לך 20 שקל לאוטובוס?')],
    choices: [{ t: 'לתת 20 שקל', fx: (S, g) => { if (g.econ.pay(20, 'עזרה לזרה')) S.rep(2); } }, { t: 'לתת 100 שקל, שתיקח מונית', fx: (S, g) => { if (g.econ.pay(100, 'עזרה לזרה')) S.rep(4); } }, { t: 'להמשיך ללכת', fx: () => {} }] },
  { id: 'gig', title: 'עבודה מזדמנת', av: 'Male_Adult_01', lines: [L('who', 'ראית במקרה מישהו שמחפש עבודה? אני צריך עזרה לפרוק ספה מהמשאית. 150 שקל, רבע שעה.')],
    choices: [{ t: 'אני כאן. בוא נרים.', fx: (S, g, E) => E.work(25, 150) }, { t: 'לא עכשיו', fx: () => {} }] },
  { id: 'musician', title: 'נגן הרחוב', av: 'Male_Adult_13', lines: [L('who', '🎸 ...ואם יש לך מטבע, הגיטרה הזאת תודה לך.')],
    choices: [{ t: 'לשים 10 שקל', fx: (S, g) => { if (g.econ.pay(10, 'נגן רחוב')) S.rep(1); } }, { t: 'לעמוד ולהקשיב', fx: (S, g) => { g.life.s.energy = Math.min(100, g.life.s.energy + 5); } }] },
  { id: 'tip', title: 'טיפ מבורסה', av: 'Business_Male_01', minLvl: 3, lines: [L('who', 'אתה בעל העסקים, נכון? טיפ בחינם: מניות של "גלים טכנולוגיות" עומדות לזנק. 20 אלף ייעשו 60. רק היום.')],
    choices: [{ t: 'להשקיע 20 אלף', fx: (S, g) => { if (!g.life.payBig(20000, 'מניות גלים')) return S.say('אין לך 20 אלף פנויים'); if (Math.random() < 0.45) { g.econ.earn(60000, 'רווח ממניות'); S.say('📈 המניה זינקה! +₪60,000'); } else S.say('📉 הטיפ היה עוקץ. 20 אלף הלכו.'); } }, { t: 'לא משקיע בטיפים מזרים', fx: (S) => S.rep(1) }] },
  { id: 'fan', title: 'מעריץ', av: 'Female_Adult_02', minLvl: 4, lines: [L('who', 'זה אתה! קראתי עליך — "מהספסל לאימפריה". אפשר תמונה?')],
    choices: [{ t: 'בשמחה', fx: (S) => S.rep(2) }, { t: 'אני ממהר', fx: (S) => S.rep(-1) }] },
];

export class Story {
  constructor(game) { this.g = game; this.reset(); this.npc = null; this.ui = null; this.cam = null; }
  reset() { this.s = { v: 1, intro: false, done: {}, active: null, step: 0, flags: {}, rep: 0, sideT: 120, sides: 0, sleptDay: null }; this.timer = null; this.side = null; }
  toJSON() { return { ...this.s }; }
  load(o) { this.reset(); if (o && o.v) Object.assign(this.s, o); else if (o === undefined) { this.s.intro = true; } this.timer = null; }
  // helpers given to mission scripts
  flag(k, v = true) { this.s.flags[k] = v; }
  has(k) { return !!this.s.flags[k]; }
  rep(n) { this.s.rep = Math.max(-100, Math.min(100, this.s.rep + n)); if (n) this.g.toast(`${n > 0 ? '⭐' : '⚠️'} מוניטין ${n > 0 ? '+' : ''}${n}`, 1.8); }
  repV() { return this.s.rep; }
  say(t) { setTimeout(() => this.g.toast(t, 4.5), 300); }
  slept() { return this.s.sleptDay != null && this.s.sleptDay >= (this.s.stepDay ?? 0); }
  repName() { const r = this.s.rep; return r >= 40 ? 'אגדה בעיר' : r >= 15 ? 'מכובד' : r >= 5 ? 'אמין' : r > -5 ? 'לא ידוע' : r > -20 ? 'מפוקפק' : 'שם רע'; }

  def(id = this.s.active) { return MAIN.find((m) => m.id === id) || (this.side?.def?.id === id ? this.side.def : null); }
  // the next main mission: the first one not done; open only when your life level allows
  next() { return MAIN.find((m) => !this.s.done[m.id]); }
  ready(m) { return m && this.g.life.level() >= (m.req || 1); }
  chapter() { const m = this.def() || this.next(); return m ? m.ch : CHAPTERS.length - 1; }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const g = this.g;
    if (!this.s.intro) { if (g.state === 'playing' && !g.player.sleepBusy) this.intro(); return; }
    // the person who gives you the next mission waits at the meeting point (a real person; spawned when you are near)
    const nx = !this.s.active && this.next();
    const at = nx && this.ready(nx) ? nx.at(g) : null, pos = g.playerPos();
    if (at && Math.hypot(at.x - pos.x, at.z - pos.z) < 120) this._npc(nx.giver, at);
    else if (!this.s.active && !this.side) this._dropNpc();
    if (this.s.active) this._run(dt);
    else if (this.side?.work) this._sideWork(dt);
    else this._sides(dt);
    // the banner at the top: the current objective (+ the timer)
    this._hudT = (this._hudT || 0) - dt; if (this._hudT <= 0) { this._hudT = 0.25; this._hud(); }
  }
  promptFor(p) {
    if (p.state !== 'foot' || this.s.active) return null;
    const m = this.next(); if (!this.ready(m)) return null;
    if (m.hoursOnly && !this._inHours(m.hoursOnly[0], m.hoursOnly[1])) { const at = m.at(this.g); if (Math.hypot(p.x - at.x, p.z - at.z) < 4) return { text: `🕐 ${CAST[m.giver].name} מגיע רק בין ${m.hoursOnly[0]}:00 ל־${m.hoursOnly[1]}:00`, action: () => {} }; return null; }
    const at = m.at(this.g); if (Math.hypot(p.x - at.x, p.z - at.z) > 3.6) return null;
    return { text: `▶ ${CHAPTERS[m.ch].split(' —')[0]}: ${m.title} — לדבר עם ${CAST[m.giver].name}`, action: () => this.begin(m.id) };
  }
  landmarks() {
    if (!this.s.intro) return [];
    const m = !this.s.active && this.next();
    if (!m || !this.ready(m)) return [];
    const at = m.at(this.g); return [{ short: m.title, name: `משימה: ${m.title} (${CAST[m.giver].name})`, icon: '❗', color: '#f1c40f', x: at.x, z: at.z }];
  }
  begin(id) {
    const m = MAIN.find((q) => q.id === id); if (!m) return;
    this.s.active = id; this.s.step = 0; this.timer = null; this.s.stepDay = this.g.life.s.day;
    this.g.gps.clear(); this.g.landmarksDirty?.();
    this._title(CHAPTERS[m.ch], m.title);
    this._enter();
  }
  _enter() {
    const m = this.def(), st = m.steps[this.s.step];
    if (!st) return this._finish();
    this.s.stepDay = this.g.life.s.day; this.s.stepAt = this.g.life.s.day * 24 + this.g.env.hour;
    if (st.label !== undefined) { this.s.step++; return this._enter(); }
    if (st.talk) return this._talk(st.talk, st.choices, (go) => { if (st.fx) st.fx(this, this.g); if (st.go) return this._goto(st.go); if (go) return this._goto(go); this.s.step++; this._enter(); });
    this.timer = st.time || null;
    if (st.drive) {
      // the van stands on a street at least 120 m from where it has to be brought back
      const g = this.g, at = st.at(g), nx = m.steps[this.s.step + 1], dest = nx && this._target(nx); this.spawned = null;
      for (let k = 0; k < 16 && !this.spawned; k++) {
        const a = k * 2.4, r = k < 8 ? 160 : 260, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, sp = g.roadsideSpot(x, z);
        if (sp && (!dest || Math.hypot(sp.x - dest.x, sp.z - dest.z) > 120)) this.spawned = g.spawnVehicleNear(st.spawn, x, z);
      }
      if (!this.spawned) { const pp = g.playerPos(); this.spawned = g.spawnVehicleNear(st.spawn, pp.x, pp.z); }
      if (this.spawned) { this.spawned.mission = true; this.g.gps.set({ x: this.spawned.x, z: this.spawned.z, name: 'המסחרית', radius: 5, mission: true }, this.g.playerPos()); } }
    else if (st.escort) { this._npc(m.giver, this.g.playerPos(), true); }
    const t = this._target(st); if (t && !st.drive) this.g.gps.set({ ...t, name: st.goto || st.cond || st.work || st.hours || st.escort, radius: st.r || 6, mission: true }, this.g.playerPos());
    this.workT = 0;
    this.g.toast(`🎯 ${st.goto || st.cond || st.work || st.hours || st.escort || st.drive}`, 4);
    this.g.save();
  }
  _goto(label) { const m = this.def(), i = m.steps.findIndex((s) => s.label === label); this.s.step = i >= 0 ? i : m.steps.length; this._enter(); }
  _target(st) { const t = st.to || st.at || st.target; return t ? t(this.g) : null; }
  _inHours(a, b) { const h = this.g.env.hour; return a < b ? h >= a && h < b : h >= a || h < b; }
  _run(dt) {
    const g = this.g, m = this.def(), st = m?.steps[this.s.step]; if (!st || g.state !== 'playing') return;
    const pos = g.playerPos(), t = this._target(st), d = t ? Math.hypot(t.x - pos.x, t.z - pos.z) : 0, p = g.player;
    if (this.timer != null) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = null; g.toast('⏱️ נגמר הזמן — מנסים שוב', 3.5); this.s.step = st.failTo ?? this.s.step; return this._enter(); }
    }
    let ok = false;
    if (st.goto) ok = d < (st.r || 6) && (!st.foot || p.state === 'foot') && (!st.inSpawned || p.vehicle === this.spawned);
    else if (st.cond) ok = st.ok(g, this);
    else if (st.hours) ok = d < 10 && this._inHours(st.from, st.until);
    else if (st.work) {
      if (d < st.r && p.state !== 'driving') { this.workT += dt; if (Math.random() < dt * 0.3 && this.npc) g.peds.say(this.npc, ['יפה, ממשיכים!', 'עוד קצת!', 'זהירות עם זה', 'כל הכבוד'][Math.floor(Math.random() * 4)], 1.8); }
      ok = this.workT >= st.secs;
    } else if (st.escort) {
      const q = this.npc; if (q) { q.state = 'follow'; const fx = pos.x - Math.sin(pos.facing || 0) * 1.6, fz = pos.z - Math.cos(pos.facing || 0) * 1.6; q.followTo = { x: fx, z: fz, yaw: pos.facing }; if (Math.hypot(q.x - pos.x, q.z - pos.z) > 40) { q.x = fx; q.z = fz; } }
      ok = d < (st.r || 4) && (!q || Math.hypot(q.x - pos.x, q.z - pos.z) < 6);
    } else if (st.drive) ok = this.spawned && p.vehicle === this.spawned && p.state === 'driving';
    if (ok) { this.s.step++; this.timer = st.time && m.steps[this.s.step]?.time ? null : null; if (st.drive && this.spawned) { /* keep the van for the next step */ } this._enter(); }
  }
  _finish() {
    const g = this.g, m = this.def(), R = m.reward || {};
    this.s.done[m.id] = true; this.s.active = null; this.timer = null; g.gps.clear();
    if (R.money) g.econ.earn(R.money, `משימה: ${m.title}`);
    if (m.steps.some((x) => x.work)) { const T = g.life.s.jobTasks; T.story = (T.story || 0) + 3; }   // a shift counts as work experience (pay slips)
    if (R.rep) this.rep(R.rep);
    this._dropNpc();
    if (this.spawned && g.player.vehicle !== this.spawned) this.spawned = null;
    const nx = m.next && MAIN.find((q) => q.id === m.next);
    this._title('המשימה הושלמה', `${m.title}${R.money ? ` · +${fmt(R.money)}` : ''}`, 3.2);
    if (nx) setTimeout(() => { if (!this.ready(nx)) g.toast(`📖 הסיפור ממשיך ברמה ${nx.req} — ${nx.title}. בינתיים: לעבוד, לחסוך, לחיות.`, 6); else { g.toast(`📱 ${CAST[nx.giver].name} מחכה לך — "${nx.title}" (❗ במפה)`, 5); g.phone?.notify?.(CAST[nx.giver].name, nx.title); } }, 3800);
    if (m.id === 'fall' && this.has('buyLogistics')) this.s.flags.logisticsHalf = true;
    g.landmarksDirty?.(); g.save();
  }

  // ------------------------------------------------------------------ the cast as real people
  _npc(who, at, follow) {
    const g = this.g, PS = g.peds; if (!PS || who === 'narrator') return;
    if (this.npc && this.npc.who === who && PS.peds.includes(this.npc)) { if (follow) return; return; }
    this._dropNpc();
    const C = CAST[who];
    const q = PS._add({ x: at.x, z: at.z, state: 'guard', yaw: 0, keep: true, homeSpot: { x: at.x, z: at.z, yaw: 0, state: 'guard', y: 0 }, phone: false, suitcase: false });
    if (!q) return;
    q.who = who; q.story = true; q.keep = true; q.walkOnly = true; q.temper = 'call'; q.rpAvatar = C.av; q.app.long = /Female/.test(C.av || '');
    PS._colors?.(); this.npc = q;
  }
  _dropNpc() { const PS = this.g.peds; if (this.npc && PS) { const i = PS.peds.indexOf(this.npc); if (i >= 0) PS.peds.splice(i, 1); PS._colors?.(); } this.npc = null; }

  // ------------------------------------------------------------------ cut scenes and dialogue
  _ensureUI() {
    if (this.ui) return;
    const bars = document.createElement('div'); bars.id = 'cineBars'; bars.innerHTML = '<i></i><i></i>'; document.body.appendChild(bars);
    const d = document.createElement('div'); d.id = 'dlg'; d.innerHTML = '<div class="dl-who"></div><div class="dl-text"></div><div class="dl-ch"></div><div class="dl-next">▼</div>'; document.body.appendChild(d);
    const tt = document.createElement('div'); tt.id = 'chTitle'; document.body.appendChild(tt);
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const c = e.target.closest('[data-c]'); if (c) this._choose(+c.dataset.c); else this._adv(); });
    this.ui = { bars, d, tt };
  }
  _title(a, b, secs = 3.6) {
    this._ensureUI(); const tt = this.ui.tt;
    tt.innerHTML = `<small>${esc(a)}</small><b>${esc(b)}</b>`; tt.classList.remove('show'); void tt.offsetWidth; tt.classList.add('show');
    clearTimeout(this._ttT); this._ttT = setTimeout(() => tt.classList.remove('show'), secs * 1000);
  }
  // lines: [[who, text]], choices: [{ t, fx, go }]; done(go) runs at the end
  _talk(lines, choices, done, opts = {}) {
    this._ensureUI();
    const g = this.g;
    this.talk = { lines, choices, done, i: 0, chose: false, crane: opts.crane, t: 0 };
    g.state = 'story'; document.body.classList.add('cine');
    this.ui.bars.classList.add('on'); this.ui.d.classList.add('show');
    const c0 = g.camera.position.clone(); this.cam = { pos: c0, look: new THREE.Vector3(g.player.x, g.player.y + 1.5, g.player.z) };
    this._line();
  }
  _line() {
    const T = this.talk, [who, text] = T.lines[T.i], C = CAST[who] || CAST.narrator, d = this.ui.d;
    d.querySelector('.dl-who').textContent = who === 'who' ? (this.side?.def?.title || '') : who === 'me' ? 'אני' : C.name ? `${C.name}${C.role ? ' · ' + C.role : ''}` : '';
    d.classList.toggle('narr', who === 'narrator');
    T.full = text; T.shown = 0; T.typing = true;
    const last = T.i === T.lines.length - 1, ch = d.querySelector('.dl-ch');
    ch.innerHTML = ''; d.classList.remove('choosing');
    if (last && T.choices) { T.pendingChoices = true; }
    T.speaker = who;
    if (this.npc && who !== 'me' && who !== 'narrator') this.g.peds.say(this.npc, text.length > 60 ? text.slice(0, 57) + '…' : text, Math.min(6, 1.5 + text.length / 18));
  }
  _adv() {
    const T = this.talk; if (!T) return;
    if (T.typing) { T.shown = T.full.length; return; }
    if (T.pendingChoices && !T.chose) return;
    if (T.i < T.lines.length - 1) { T.i++; this._line(); return; }
    this._endTalk();
  }
  _choose(k) {
    const T = this.talk; if (!T || !T.choices || T.chose) return;
    const c = T.choices[k]; T.chose = true;
    this.ui.d.querySelector('.dl-ch').innerHTML = '';
    this.ui.d.querySelector('.dl-text').textContent = `“${c.t}”`; this.ui.d.querySelector('.dl-who').textContent = 'אני';
    if (c.fx) c.fx(this, this.g, this._sideHelpers());
    T.go = c.go;
    setTimeout(() => this._endTalk(), 900);
  }
  _endTalk() {
    const T = this.talk; if (!T) return;
    this.talk = null;
    this.ui.bars.classList.remove('on'); this.ui.d.classList.remove('show'); document.body.classList.remove('cine');
    this.g.rig.first = true;
    if (this.g.state === 'story') { this.g.state = 'playing'; this.g.input.endFrame(); this.g.clock.getDelta(); }
    T.done?.(T.go);
  }
  // runs every frame while a cut scene is on (game state 'story'): the camera, the typewriter, the keys
  frame(dt) {
    const g = this.g, T = this.talk; if (!T) { g.state = 'playing'; return; }
    T.t += dt;
    if (T.typing) { T.shown = Math.min(T.full.length, T.shown + dt * 45); this.ui.d.querySelector('.dl-text').textContent = T.full.slice(0, Math.floor(T.shown)); if (T.shown >= T.full.length) { T.typing = false; if (T.pendingChoices && !T.chose) this._showChoices(); } }
    const inp = g.input;
    if (inp.wasPressed('interact') || inp.wasPressed('jump') || inp.wasPressed('fire')) this._adv();
    for (let k = 0; k < 3; k++) if (inp.wasPressed('char' + (k + 1)) && T.pendingChoices && !T.typing) this._choose(k);
    inp.endFrame?.();
    // camera: a crane shot from the sky (the opening), or a two-shot of you and the person you talk to
    const p = g.player, pp = new THREE.Vector3(p.x, p.y + 1.55, p.z), cam = g.camera;
    let want, look;
    if (T.crane) {
      const k = Math.min(1, T.t / 9), e = 1 - (1 - k) ** 3, a = (p.facing || 0) + Math.PI + (1 - e) * 1.2;
      want = new THREE.Vector3(p.x + Math.sin(a) * (4 + (1 - e) * 60), p.y + 1.8 + (1 - e) * 70, p.z + Math.cos(a) * (4 + (1 - e) * 60));
      look = pp.clone(); look.y -= (1 - e) * 1.0;
    } else {
      const q = this.npc && Math.hypot(this.npc.x - p.x, this.npc.z - p.z) < 12 ? this.npc : null;
      if (q) {
        const qp = new THREE.Vector3(q.x, (q.y || p.y) + 1.55, q.z), mid = pp.clone().add(qp).multiplyScalar(0.5);
        const dx = qp.x - pp.x, dz = qp.z - pp.z, L2 = Math.hypot(dx, dz) || 1, side = (T.speaker === 'me' ? -1 : 1);
        want = mid.clone().add(new THREE.Vector3(-dz / L2 * 3.4 * side + dx / L2 * -0.6 * side, 0.15, dx / L2 * 3.4 * side + dz / L2 * -0.6 * side));
        look = T.speaker === 'me' ? pp : qp;
        // the two of you face each other
        p.facing = Math.atan2(dx, dz); p.object.rotation.y = p.facing; q.yaw = Math.atan2(-dx, -dz); if (q.homeSpot) q.homeSpot.yaw = q.yaw;
      } else { const a = (p.facing || 0) + 2.4; want = new THREE.Vector3(p.x + Math.sin(a) * 3.2, p.y + 1.7, p.z + Math.cos(a) * 3.2); look = pp; }
    }
    this.cam.pos.lerp(want, 1 - Math.exp(-dt * 3)); this.cam.look.lerp(look, 1 - Math.exp(-dt * 4));
    cam.position.copy(this.cam.pos); cam.lookAt(this.cam.look);
    p.model.animate(dt, { speed: 0, grounded: true, mode: p.state === 'sitting' ? 'sit' : 'foot' });
  }
  _showChoices() {
    const T = this.talk, ch = this.ui.d.querySelector('.dl-ch');
    ch.innerHTML = T.choices.map((c, k) => `<button type="button" data-c="${k}"><kbd>${k + 1}</kbd>${esc(c.t)}</button>`).join('');
    this.ui.d.classList.add('choosing');
  }

  // ------------------------------------------------------------------ the opening
  intro() {
    this.s.intro = true;
    this._title('פרק 1', 'מאפס', 5);
    this._talk([
      L('narrator', 'לוס אנטוס. עיר של מגדלים, מכוניות יוקרה ואנשים שאף פעם לא מסתכלים למטה.'),
      L('narrator', 'ואתה — למטה. אלף שקל בכיס. בגדים פשוטים. בלי בית, בלי רכב, בלי עבודה.'),
      L('narrator', 'אבל יש לך משהו שאין לאף אחד מהם: כלום להפסיד.'),
      L('narrator', 'זקן אחד בכיכר מסתכל עליך כבר כמה דקות. אולי כדאי לדבר איתו.'),
    ], null, () => { const m = MAIN[0]; this.g.toast(`❗ ${CAST[m.giver].name} מחכה לך בכיכר — לך אליו ולחץ E`, 5); this.g.landmarksDirty?.(); this.g.save(); }, { crane: true });
  }

  // ------------------------------------------------------------------ random encounters
  _sides(dt) {
    const g = this.g, p = g.player;
    if (p.state !== 'foot' || g.police?.level || this.s.active || !this.s.done.night) return;
    this.s.sideT -= dt; if (this.s.sideT > 0) return;
    this.s.sideT = 150 + Math.random() * 150;
    const pool = SIDE.filter((E) => (E.minLvl || 1) <= g.life.level()); const E = pool[Math.floor(Math.random() * pool.length)];
    const pos = g.playerPos(), at = { x: pos.x + Math.sin(pos.facing || 0) * 2.2, z: pos.z + Math.cos(pos.facing || 0) * 2.2 };
    this.side = { def: { id: E.id, title: E.title }, E };
    CAST.who = { name: E.title, av: E.av };
    if (E.id !== 'wallet') this._npc('who', at);
    this._talk(E.lines, E.choices, () => { this.s.sides++; if (!this.side?.find && !this.side?.work) this._endSide(); }, {});
  }
  _sideHelpers() {
    return {
      find: () => { // the owner of the wallet: somewhere along the street, marked on the map
        const g = this.g, pos = g.playerPos(), s = g.roadsideSpot(pos.x + 50, pos.z + 30) || { x: pos.x + 40, z: pos.z + 20 };
        this.side.find = { x: s.x + 2.5, z: s.z }; this._npc('who', this.side.find); g.gps.set({ ...this.side.find, name: 'בעל הארנק', radius: 3, mission: true }, pos);
        g.toast('🔎 בעל הארנק נראה ברחוב הסמוך — מסומן במפה', 3.5);
      },
      work: (secs, pay) => { this.side.work = { t: 0, secs, pay }; this.g.toast(`💪 עזור לפרוק — הישאר ליד ${secs} שניות`, 3); },
    };
  }
  _sideWork(dt) {
    const g = this.g, W = this.side.work, q = this.npc, pos = g.playerPos();
    if (!q || Math.hypot(q.x - pos.x, q.z - pos.z) < 6) W.t += dt;
    if (W.t >= W.secs) { g.econ.earn(W.pay, 'עבודה מזדמנת'); g.toast(`💵 +${fmt(W.pay)} — "תודה, אחי!"`, 3); this.rep(1); this._endSide(); }
  }
  _endSide() { this._dropNpc(); this.side = null; delete CAST.who; this.g.gps.clear(); }
  // the wallet owner reached
  sidePrompt(p) {
    const F = this.side?.find; if (!F || Math.hypot(p.x - F.x, p.z - F.z) > 3) return null;
    return { text: '👛 להחזיר את הארנק', action: () => { const E = this.side.E; this._talk(E.find, null, () => { E.findFx(this, this.g); this._endSide(); }); } };
  }
  // the banner at the top of the screen: the current objective, the time left
  _hud() {
    let el = document.getElementById('storyObj');
    if (!el) { el = document.createElement('div'); el.id = 'storyObj'; document.getElementById('hud')?.appendChild(el); }
    const m = this.s.active && this.def(), st = m?.steps[this.s.step];
    let txt = '';
    if (st && !st.talk) {
      txt = `${st.goto || st.cond || st.work || st.hours || st.escort || st.drive}`;
      if (st.work) txt += ` · ${Math.min(100, Math.round(this.workT / st.secs * 100))}%`;
      if (this.timer != null) txt += ` · ⏱️ ${Math.floor(this.timer / 60)}:${String(Math.floor(this.timer % 60)).padStart(2, '0')}`;
    } else if (this.side?.work) txt = `💪 עבודה מזדמנת · ${Math.min(100, Math.round(this.side.work.t / this.side.work.secs * 100))}%`;
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.toggle('show', !!txt);
    el.classList.toggle('urgent', this.timer != null && this.timer < 30);
  }
  // ------------------------------------------------------------------ the journal (a tab in the life panel)
  journal(sec, row, nav) {
    const S = this.s, g = this.g;
    sec(`📖 הסיפור שלי · מוניטין ${S.rep > 0 ? '+' : ''}${S.rep} (${this.repName()})`);
    const cur = this.s.active && this.def(), nx = this.next();
    if (cur) { const st = cur.steps[this.s.step]; row(`▶ עכשיו: ${cur.title}`, st && !st.talk ? `${st.goto || st.cond || st.work || st.hours || st.escort || st.drive}` : 'שיחה', 'לבטל', () => { this.s.active = null; this.timer = null; this.g.gps.clear(); this._dropNpc(); return 'המשימה בוטלה — אפשר להתחיל שוב אצל הדמות'; }); }
    else if (nx) {
      if (this.ready(nx)) { const at = nx.at(g); row(`❗ הבא: ${nx.title}`, `${CHAPTERS[nx.ch]} · ${CAST[nx.giver].name} מחכה לך${nx.hoursOnly ? ` (רק בין ${nx.hoursOnly[0]}:00 ל־${nx.hoursOnly[1]}:00)` : ''}`, 'נווט', nav(at, nx.title)); }
      else row(`🔒 הבא: ${nx.title}`, `${CHAPTERS[nx.ch]} · נפתח ברמה ${nx.req}. עד אז — לעבוד, לחסוך ולהתקדם בחיים`);
    } else row('👑 הסיפור הושלם', 'מהספסל בכיכר — למיליארד. העיר שלך.');
    CHAPTERS.forEach((c, i) => {
      const ms = MAIN.filter((m) => m.ch === i), done = ms.filter((m) => S.done[m.id]).length;
      if (!done && !(cur && cur.ch === i) && !(nx && nx.ch === i)) return;
      sec(`${c} · ${done}/${ms.length}`);
      for (const m of ms) row(`${S.done[m.id] ? '✅' : cur?.id === m.id ? '▶' : '⬜'} ${m.title}`, S.done[m.id] ? (m.reward?.money ? `+${fmt(m.reward.money)}` : '') : '');
    });
    const fl = S.flags, picks = [fl.honest && 'החזרת את העודף ללקוח', fl.kept && 'שמרת עודף שלא שלך', fl.reportedKobi && 'דיווחת על קובי', fl.tookBox && 'לקחת ארגז "שנפל"', fl.landlord && 'מרים סידרה לך בעל בית', fl.cafeDeal && 'קנית את קפה גלים בעסקה הוגנת', fl.exposedRafael && 'חשפת את רפאל', fl.rafaelShares && 'קנית את המניות של רפאל', fl.war && 'סירבת למרקוביץ', fl.soldOut && 'מכרת למרקוביץ', fl.sterling && 'השקעה מקרן סטרלינג'].filter(Boolean);
    if (picks.length) { sec('ההחלטות שלך'); for (const t of picks) row(`• ${t}`, ''); }
    row(`🎲 מפגשים ברחוב: ${S.sides}`, 'אנשים עוצרים אותך ברחוב — ארנק אבוד, עבודה מזדמנת, טיפים ומעריצים');
  }
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
