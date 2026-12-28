// The campaign: Operation "Sword of Dawn" (חרב השחר). An engineer, Dr. Eitan Mor, was kidnapped from a convoy and is
// held in the village of Kafr Sahil. Each mission is the same night seen from another role: the sniper on the ridge
// covering team Scorpion, and the team on the ground (as its commander or as a soldier). Missions are scripts of
// phases with objectives, radio dialogue and events; the world reacts (lookouts, alarms, reinforcements, a helicopter).
import * as THREE from 'three';
import { Human } from '../people/human.js';
import { Teammate, Enemy, Hostage } from '../ai/agents.js';
import { TEAM, HQ, PILOT, bearing } from './unit.js';
import { PLACES } from '../world/terrain.js';
import { helicopter, spinHeli } from '../world/props.js';
import { WEAPONS, buildWeapon } from './weapons.js';
import { Ops, populateRooms, captiveGroup } from './ops.js';

export const MISSIONS = [
  { id: 'hawk', n: '01', code: 'OP. SWORD OF DAWN — 01 / HAWK EYE', title: 'עין הנץ', place: 'רכס אל־נסר, 380 מ׳ מכפר סאחל', time: 'dawn', timeName: 'עלות השחר, 05:12',
    roles: ['sniper'], tag: 'צלף',
    text: `לפני 36 שעות נחטף ד"ר איתן מור, מהנדס מים, משיירה בכביש 90. מודיעין מאתר אותו בבית בכפר סאחל, מוחזק בידי חוליה חמושה של כ־15 מחבלים.

צוות עקרב יתקדם לכפר דרך הוואדי, יפרוץ למתחם ויחלץ את מור. אתה בעמדת הצליפה על הרכס, יחד עם התצפיתן ינשוף.

בכפר יש שני תצפיתנים על הגגות. כל עוד הם חיים - הצוות לא יכול להיכנס בלי להתגלות. אחרי הפריצה - הכפר יתעורר. אתה העיניים והחיפוי שלהם עד שהמסוק אוסף אותם בנקודת החילוץ.`,
    obj: ['חסל את שני התצפיתנים על הגגות', 'כסה על הצוות עד למתחם', 'הגן על הצוות והחטוף בחילוץ', 'שמור על הצוות בחיים'],
    howto: { goal: 'אתה צלף על רכס, 400 מטר מהכפר. אתה לא הולך לשום מקום — התפקיד שלך הוא לירות מרחוק ולשמור על הצוות שמתקדם לכפר.',
      steps: ['הסתכל לכיוון הכפר — הוא מולך, בכיוון היהלום הצהוב ◇ שבראש המסך.', ['לחץ <b>כוונת</b> כדי להסתכל דרך הכוונת הטלסקופית — <b>+</b> מקרב, <b>−</b> מרחיק.', 'לחץ על <b>הכפתור הימני</b> בעכבר (החזק) כדי להסתכל דרך הכוונת הטלסקופית. <b>+ / −</b> או הגלגלת מקרבים ומרחיקים.'],
        'חפש את שני התצפיתנים על הגגות — הם מסומנים ביהלום צהוב ◇ עם המרחק.', ['שים את הצלב עליהם, הכוונת לא זזה — לחץ <b>ירי</b>.', 'שים את הצלב עליהם, ולחץ על <b>הכפתור השמאלי</b> לירי.'],
        'אחרי ששניהם נופלים הצוות פורץ לבית. ירה בכל מי שיורה עליהם, עד שהמסוק אוסף אותם.'] } },
  { id: 'dawn', n: '02', code: 'OP. SWORD OF DAWN — 02 / BREACH', title: 'פריצה', place: 'כפר סאחל', time: 'dawn', timeName: 'עלות השחר, 05:20',
    roles: ['commander', 'soldier'], tag: 'צוות', unlockAfter: 'hawk',
    text: `אותו לילה, מהקרקע. ינשוף על הרכס מכסה אתכם עם רובה הצלפים.

התקדמו מהוואדי אל המתחם במערב הכפר, פרצו פנימה, חלצו את ד"ר מור והביאו אותו בחיים לנקודת החילוץ ממזרח, שם ינחת המסוק.

כמפקד: אתה נותן את הפקודות לצוות (מקש T). כלוחם: אבי מוביל, ואתה חלק מהצוות.`,
    obj: ['התקדמו לשולי הכפר', 'פרצו למתחם וחלצו את החטוף', 'הביאו את החטוף לנקודת החילוץ', 'לפחות שניים מהצוות שורדים'],
    howto: { goal: 'אתה לוחם בצוות של ארבעה. צריך להגיע לבית בכפר, להוציא משם את החטוף ולהביא אותו למסוק.',
      steps: [['הזז את <b>הצד השמאלי של המסך</b> כדי ללכת (עד הסוף קדימה = ריצה), וגרור בצד הימני כדי להסתכל.', '<b>W A S D</b> ללכת, <b>Shift</b> לרוץ, העכבר להסתכל.'], 'לך לכיוון היהלום הצהוב ◇ — הוא תמיד מראה לאן הולכים עכשיו, עם המרחק.',
        ['<b>ירי</b> לירות, <b>כוונת</b> לכוון במדויק, <b>טעינה</b> כשנגמרים הכדורים.', '<b>כפתור שמאלי</b> לירות, <b>ימני</b> לכוון, <b>R</b> לטעון.'], ['כשמגיעים לחטוף לוחצים <b>פעולה</b> כדי לשחרר אותו. כמפקד — <b>פקודות</b> נותן הוראות לצוות.', 'כשמגיעים לחטוף לוחצים <b>F</b> כדי לשחרר אותו. כמפקד — <b>T</b> ואז 1–5 נותן הוראות לצוות.'],
        'הובילו אותו לנקודת החילוץ — המסוק נוחת כשכולם שם.'] } },
  { id: 'depot', n: '03', code: 'OP. IRON CACHE — 03 / DEPOT', title: 'מחסן הנשק', place: 'מחסן נשק של האויב, ממזרח לכביש', time: 'dusk', timeName: 'שקיעה, 18:40', roles: ['soldier'], tag: 'פשיטה',
    text: `מודיעין איתר מחסן נשק גדול ממזרח לכביש: חצר מוקפת חומה, שני מגדלי שמירה ומבנה מחסן ענק. משם מגיע הנשק לחוליות בכפר.

אתה מוביל את צוות עקרב: נקו את החצר, פרצו את דלת המחסן עם מטען, נקו את האולם, קחו מה שצריך מכלוב הנשק — והשמידו את מאגר התחמושת. 45 שניות לצאת לפני הפיצוץ.`,
    obj: ['נקה את החצר', 'פרוץ למחסן עם מטען', 'נקה את המחסן', 'השמד את מאגר התחמושת וצא'],
    howto: { goal: 'פשיטה מהירה: אתה והצוות פורצים למחסן נשק של האויב, מנקים אותו ומפוצצים אותו.',
      steps: [['הזז את <b>הצד השמאלי של המסך</b> כדי ללכת (עד הסוף קדימה = ריצה), גרור בצד הימני כדי להסתכל — גם למעלה ולמטה.', '<b>W A S D</b> ללכת, <b>Shift</b> לרוץ, <b>Space</b> לקפוץ, העכבר להסתכל.'],
        ['<b>ירי</b> לירות, <b>כוונת</b> לכוון, <b>טעינה</b>, <b>רימון</b> לזרוק רימון (יש 3). אחרי כמה שניות בלי פגיעות — החיים חוזרים.', 'כפתור שמאלי לירות, ימני לכוון, <b>R</b> לטעון, <b>G</b> לזרוק רימון (יש 3), <b>C</b> כריעה. אחרי כמה שניות בלי פגיעות — החיים חוזרים.'],
        'בצד מחכה <b>ג׳יפ</b> — אפשר לנסוע איתו (והצוות עולה איתך). המפה העגולה למעלה מראה אותך, את הצוות (כחול) ואת היעד (צהוב).',
        'לך לכיוון היהלום הצהוב ◇. קודם החצר — תוריד את השומרים במגדלים ובשער, תשתמש במכולות ובטנדרים כמחסה.',
        'זהירות, צלפים! אחד על גג המחסן ואחד על דיונה מצפון־מזרח. כשצלף מכוון עליך רואים <b>נצנוץ לבן</b> בעדשה — יש לך שתי שניות לזוז למחסה או לירות בו.',
        ['ליד דלת המחסן לחץ <b>פעולה</b> — מטען פריצה. התרחק, בום, והצוות נכנס איתך.', 'ליד דלת המחסן לחץ <b>F</b> — מטען פריצה. התרחק, בום, והצוות נכנס איתך.'],
        ['בפנים: בכלוב הנשק (פינה שמאלית אחורית) <b>פעולה</b> ליד שולחן = נשק חדש, ליד ארגז = תחמושת ורימונים.', 'בפנים: בכלוב הנשק (פינה שמאלית אחורית) <b>F</b> ליד שולחן = נשק חדש, ליד ארגז = תחמושת ורימונים.'],
        'בסוף — מטען על ערימת הארגזים עם הסימון האדום, ויש לך 45 שניות לברוח לנקודת האיסוף!'] } },
  { id: 'open', n: '∞', code: 'OPEN WORLD — AREA OF OPERATIONS', title: 'עולם פתוח — שטח הפעולה', place: 'כל המפה: בסיס, כבישים, מדבר, כפר', time: 'morning', timeName: 'בוקר, 08:30', roles: ['operator'], tag: 'עולם פתוח', open: true,
    text: `כל שטח הפעולה פתוח. האויב מחזיק שש עמדות ברחבי המפה: מחסום על הכביש, מחנה במדבר המערבי, מחסן הנשק, עמדת אנטנה על הגבעות במזרח, קן צלפים על הרכס וכפר סאחל.

אתה מפקד צוות עקרב: ארבעה לוחמים שהולכים איתך, מחליטים לבד איפה לעמוד ומקשיבים לפקודות. לרשותך ג׳יפים, ניידת, נגמ״ש, מסוק ומטוס — אפשר לנהוג בעצמך או לבקש מהצוות לנהוג (פקודה 8).

בחר בכל סדר שתרצה. היעד הקרוב תמיד מסומן על המסך ובמפה, עם הסבר מה מחכה שם ואיך כדאי לתקוף.`,
    obj: ['נקה את כל שש העמדות', 'השתמש בצוות ובכלי הרכב', 'צלף מרחוק כשיש צלפי אויב'],
    howto: { goal: 'עולם פתוח: שש עמדות אויב ברחבי המפה. אתה והצוות מנקים אותן בכל סדר שתבחרו — ברגל, ברכב או מהאוויר.',
      steps: ['היעד הקרוב מסומן ביהלום צהוב ◇ עם המרחק, ובמפה העגולה (עיגולים אדומים = עמדות אויב, ירוק = נוקה). למעלה מימין כתוב מה יש שם ואיך כדאי לתקוף.',
        ['יש לך שלושה נשקים: קרבין, <b>רובה צלפים</b> (טווח 1,200 מ׳) ואקדח. <b>החלף נשק</b> עובר ביניהם.', 'יש לך שלושה נשקים: קרבין, <b>רובה צלפים</b> (טווח 1,200 מ׳) ואקדח. <b>1/2/3</b> או <b>X</b> או הגלגלת מחליפים.'],
        ['<b>שתי אצבעות</b> על המסך — מרחיקים ביניהן כדי להגדיל (עד ×2), מקרבים כדי לראות את עצמך מאחור. ברכב ובמסוק: מקרבים = מצלמה מבחוץ ולמעלה, מרחיקים = תא הנהג.', '<b>+</b> / <b>−</b> מגדילים (עד ×2) ומקטינים — מתחת ל־×1 רואים את עצמך מאחור. ברכב: מצלמה מבחוץ ולמעלה.'],
        ['הצוות הולך איתך ובוחר לבד עמדות. <b>פקודות</b>: עקבו, המתינו, התקדמו לנקודה, התכנסו, חזרו, תקפו — ו־<b>8 נהג</b>: לוחם לוקח רכב, אוסף אותך ונוסע ליעד.', 'הצוות הולך איתך ובוחר לבד עמדות. <b>T</b> ואז מספר: 1 עקבו · 2 המתינו · 3 התקדמו לנקודה · 4 התכנסו · 5 חזרו · 6 תקפו · <b>8 נהג</b> — לוחם לוקח רכב, אוסף אותך ונוסע ליעד.'],
        ['ליד רכב — <b>פעולה</b> כדי לנהוג בעצמך. ברכב שהצוות נוהג — <b>פעולה</b> עולה כנוסע, <b>יציאה</b> עוצר ומוריד.', 'ליד רכב — <b>F</b> כדי לנהוג בעצמך. ברכב שהצוות נוהג — <b>F</b> עולה כנוסע, ושוב <b>F</b> עוצר ומוריד.'],
        ['בבסיס מחכות <b>שלוש חוליות</b> — גש לחייל ולחץ <b>פעולה</b> כדי לצרף את החוליה שלו. מכל מקום: כפתור <b>צוותים</b> למעלה — בוחרים חוליה, ושולחים אותה אליך ברכב או ברגל.', 'בבסיס מחכות <b>שלוש חוליות</b> — גש לחייל ולחץ <b>F</b> כדי לצרף את החוליה שלו. מכל מקום: <b>Y</b> — תפריט צוותים: בוחרים חוליה, ברכב או ברגל.'],
        'כל עמדה שמנוקה ממלאת לך תחמושת ורימונים. נפגעת? חוזרים לבסיס אחרי כמה שניות, והעמדות שניקית נשארות נקיות.'] } },
  { id: 'sandbox', n: '∞', code: 'OPEN WORLD', title: 'עולם פתוח', place: 'כל המפה', time: 'morning', timeName: 'בוקר, 08:30', roles: ['operator'], tag: 'חופשי', open: true, sandbox: true,
    text: `בלי משימות ובלי מטרות — סתם לשחק. כל המפה פתוחה: חמושים מחזיקים עמדות ומסיירים במדבר, ועמדה שניקית מתמלאת שוב אחרי כמה דקות.

לוקחים כל רכב שרואים — ג׳יפים, טנדרים, ניידת, נגמ״ש, מסוק ומטוס. בבסיס מחכות חוליות שאפשר לצרף לצוות מתי שבא לך.`,
    obj: ['אין משימה', 'כל רכב — נוהגים', 'חוליות בבסיס — מצרפים'],
    howto: { goal: 'עולם פתוח: אין משימות. אתה והצבא שלך יוצאים למבצעים — נוסעים, טסים, נלחמים ומשחררים חטופים.',
      steps: ['מתקרבים לעמדת אויב? מתחיל תדריך קצר (אפשר <b>דלג</b>). אחריו הצוות נשאר איתך ובא אחריך לכל מקום — אתה מחסל את המחבלים ומשחרר את החטופים. רוצה שייכנסו לבד? <b>פקודות</b> → תקיפה.',
        'בעיר: שני בנייני מגורים וארבעה בתים עם חטופים. הדלתות סגורות — עמוד ליד דלת ולחץ <b>F</b> לפרוץ (או פקודה 7 והצוות פורץ). נקה את החדר ושחרר את החטופים.', 'עיגולים אדומים במפה = עמדות אויב. יש גם סיורים של חמושים שמסתובבים בשטח.',
        ['כל רכב בעולם נוסע: גש אליו ולחץ <b>פעולה</b>. ברכב, <b>שתי אצבעות</b>: מקרבים = מבחוץ ולמעלה, מרחיקים = תא הנהג.', 'כל רכב בעולם נוסע: גש אליו ולחץ <b>F</b>. ברכב, <b>+ / −</b>: מבחוץ ולמעלה או תא הנהג.'],
        ['בבסיס מחכות חוליות — גש לחייל ולחץ <b>פעולה</b> כדי לצרף. מכל מקום: כפתור <b>צוותים</b> — ברכב או ברגל.', 'בבסיס מחכות חוליות — גש לחייל ולחץ <b>F</b> כדי לצרף. מכל מקום: <b>Y</b> — ברכב או ברגל.'],
        'הבסיס גדול: חומה גבוהה, מגדלי שמירה עם שומרים, שש חוליות ושלושה מסוקים. מדי פעם <b>הבסיס מותקף</b> — רצים לחומה ומגינים.',
        'כשכולם לא נכנסים לרכב או למסוק שלך — השאר לוקחים עוד אחד ונוסעים/טסים אחריך, ונוחתים לידך.',
        'נפגעת? חוזרים לבסיס אחרי כמה שניות.'] } },
  { id: 'base', n: '—', code: 'FOB GIDEON', title: 'בסיס גדעון — סיור חופשי', place: 'בסיס גדעון', time: 'morning', timeName: 'בוקר, 09:40', roles: ['soldier'], tag: 'חופשי', free: true,
    text: 'הבסיס של היחידה. סייר בין האוהלים, חדר המבצעים, מגרש הרכבים ומנחת המסוקים. חברי הצוות כאן - גש ודבר איתם (F). מטווח בצפון־מזרח הבסיס לתרגול ירי.', obj: ['סייר בבסיס', 'דבר עם חברי הצוות'],
    howto: { goal: 'סיור חופשי בבסיס — אין אויבים, אפשר ללמוד את השליטה בנחת.',
      steps: [['הזז את <b>הצד השמאלי של המסך</b> כדי ללכת (עד הסוף קדימה = ריצה), וגרור בצד הימני כדי להסתכל.', '<b>W A S D</b> ללכת, <b>Shift</b> לרוץ, העכבר להסתכל.'], 'היכנס לחדר המבצעים (הבניין הגדול עם הדלת בצד המזרחי), לאוהלים ולמנחת המסוק.',
        ['גש לחבר צוות ולחץ <b>פעולה</b> כדי לדבר איתו.', 'גש לחבר צוות ולחץ <b>F</b> כדי לדבר איתו.'], ['נסה <b>ירי</b>, <b>כוונת</b>, <b>טעינה</b>, <b>רימון</b>, <b>שכיבה</b> ו<b>קפיצה</b>.', 'נסה ירי (כפתור שמאלי), כוונת (ימני), R טעינה, C כריעה, Z שכיבה, Space קפיצה.'],
        ['כלי רכב: ליד הדלת מופיע <b>פעולה</b> — נכנסים. בפנים: המקל נוהג, <b>בלם</b>/<b>למעלה</b>, <b>מצלמה</b>, <b>יציאה</b>. ג׳יפים בחניה בתוך הבסיס, מסוק במנחת, מטוס בשדה התעופה מדרום־מזרח (הסימון במפה מוביל אליהם).', 'כלי רכב: ליד הדלת לחץ <b>F</b>. W/S גז ובלם, A/D הגה, <b>V</b> מצלמה, <b>H</b> צופר, <b>L</b> סירנה. במסוק Space עולה ו־C יורד; במטוס Space מצערת, ואז W להמראה. ג׳יפים בחניה בתוך הבסיס, מסוק במנחת, מטוס בשדה התעופה מדרום־מזרח (הסימון במפה מוביל אליהם).'],
        ['<b>פקודות</b> לצוות: עקבו, המתינו, התקדמו לנקודה (לאן שאתה מסתכל), התכנסו לידי, חזרו אליי. כשהם עוקבים — הם עולים איתך לרכב.', '<b>T</b> ואז מספר — פקודות לצוות: 1 עקבו · 2 המתינו · 3 התקדמו לנקודה (לאן שאתה מסתכל) · 4 התכנסו לידי · 5 חזרו אליי. כשהם עוקבים — הם עולים איתך לרכב.']] } },
];
export const ROLES = {
  sniper: { name: 'צלף', desc: 'M24 עם כוונת 6x/12x, עמדה על הרכס, חיפוי לצוות', primary: 'sniper', secondary: 'pistol' },
  commander: { name: 'מפקד צוות', desc: 'אתה מוביל ונותן פקודות לצוות (T)', primary: null, secondary: 'pistol' },
  operator: { name: 'מפקד צוות — עולם פתוח', desc: 'קרבין + רובה צלפים + אקדח, 4 לוחמים איתך', primary: null, secondary: 'pistol' },
  soldier: { name: 'לוחם יחידה מיוחדת', desc: 'חלק מהצוות, אבי מוביל', primary: null, secondary: 'pistol' },
  police: { name: 'שוטר — ימ"מ', desc: 'משימות משטרתיות, סיורים ואבטחה — בשלב 6', locked: true },
  pilot: { name: 'טייס מסוק', desc: 'הטסת מסוק ותמיכה אווירית — בשלב 6', locked: true },
};

const rnd = (a, b) => a + Math.random() * (b - a);
const ENEMY_BODIES = ['Male_Adult_01', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_09', 'Male_Adult_10', 'Male_Adult_12'];

export class Mission {
  constructor(game, def, role) {
    this.G = game; this.def = def; this.role = role; this.t = 0; this.phase = 0; this.flags = {}; game.flags = this.flags;
    this.team = []; this.enemies = []; this.done = false; this.events = []; this.objIdx = 0; this.markers = [];
  }
  // ------------------------------------------------------------------------------------------- spawning
  async spawnTeam(members, positions, o = {}) {
    const G = this.G, out = [];
    await Promise.all(members.map(async (M, i) => {
      const h = new Human(G, { body: 'Military_Male_01', head: M.head, weapon: o.weapons?.[i] || (M.id === 'omer' ? 'dmr' : 'carbine'), team: 'blue', name: M.short, hp: 140 });
      await h.load(); const p = positions[i]; h.setPos(p[0], p[1], p[2] ?? 0);
      const a = new Teammate(G, h, M, { slot: i, weapon: o.weapons?.[i] || (M.id === 'omer' ? 'dmr' : 'carbine') });
      a.h.onDeath = () => this.onTeamDeath(a); out[i] = a;
    }));
    for (const a of out) { G.actors.push(a.h); G.agents.push(a); if (!o.reserve) this.team.push(a); }
    return out;
  }
  async spawnEnemy(x, z, o = {}) {
    const G = this.G, body = o.body || ENEMY_BODIES[Math.floor(Math.random() * ENEMY_BODIES.length)];
    const h = new Human(G, { body, weapon: o.weapon || 'carbine', team: 'red', hp: o.hp ?? 85, noHelmet: true });
    await h.load(); h.setPos(x, z, o.yaw ?? rnd(0, 6.28));
    if (o.y != null) h.pos.y = o.y;
    const a = new Enemy(G, h, o); if (o.face != null) a.faceHome = o.face;
    h.onDeath = (from) => this.onEnemyDeath(a, from);
    G.actors.push(h); G.agents.push(a); this.enemies.push(a);
    return a;
  }
  async spawnHostage() {
    const G = this.G, s = G.world.spots.hostage, h = new Human(G, { body: 'Business_Male_01', team: 'civ', hp: 100, name: 'ד"ר מור' });
    await h.load(); h.setPos(s.x, s.z, rnd(0, 6)); h.pos.y = PLACES.village.h + 0.2;
    this.hostage = new Hostage(G, h); h.onDeath = () => this.fail('החטוף נהרג.');
    G.actors.push(h); G.agents.push(this.hostage);
  }
  // the enemy force in the village
  async spawnVillage(o = {}) {
    const W = this.G.world, V = PLACES.village, roofs = W.vill.roofs, hvt = W.spots.hvtHouse, stage = this.stage;
    const jobs = [];
    // lookouts on the two roofs nearest the team's approach
    const byStage = roofs.filter((r) => Math.hypot(r.x - hvt.x, r.z - hvt.z) > 25).sort((a, b) => Math.hypot(a.x - stage.x, a.z - stage.z) - Math.hypot(b.x - stage.x, b.z - stage.z));
    this.lookoutRoofs = [byStage[0], byStage[2] || byStage[1]];
    for (const r of this.lookoutRoofs) jobs.push(this.spawnEnemy(r.x, r.z, { roof: true, y: r.y - 0.15, view: 150, kind: 'guard', face: Math.atan2(stage.x - r.x, stage.z - r.z), gesture: 'look', weapon: 'carbine', lookout: true }));
    // a patrol pair along the south-east edge
    const pat = [[V.x + 60, V.z + 70], [V.x + 85, V.z + 20], [V.x + 70, V.z - 40], [V.x + 20, V.z + 95]];
    for (let i = 0; i < 2; i++) jobs.push(this.spawnEnemy(pat[0][0] + i * 1.5, pat[0][1] + i, { kind: 'patrol', patrol: pat, view: 80 }));
    // guards at the target compound and inside
    const gate = W.spots.hvtGate, door = W.spots.hvtDoor;
    jobs.push(this.spawnEnemy(gate.x + gate.ox * 2.5 + 1.5, gate.z + gate.oz * 2.5 + 1.5, { kind: 'guard', gesture: 'talk', face: Math.atan2(gate.ox, gate.oz) }));
    jobs.push(this.spawnEnemy(gate.x + gate.ox * 2.5 - 1.2, gate.z + gate.oz * 2.5 - 1.0, { kind: 'guard', gesture: 'look', face: Math.atan2(gate.ox, gate.oz) }));
    jobs.push(this.spawnEnemy(door.x - door.ox * 2, door.z - door.oz * 2, { kind: 'guard', inside: true, view: 25, gesture: 'nervous' }));
    // groups idling around the village (talking, smoking, looking around)
    const C = W.vill.compounds.filter((c) => !c.hvt).sort(() => Math.random() - 0.5).slice(0, 6);
    for (const c of C) jobs.push(this.spawnEnemy(c.x + rnd(-3, 3), c.z + rnd(-3, 3), { kind: 'guard', gesture: Math.random() < 0.5 ? 'talk' : 'look' }));
    jobs.push(this.spawnEnemy(V.x + rnd(-6, 6), V.z + rnd(-6, 6), { kind: 'guard', gesture: 'talk' }));
    jobs.push(this.spawnEnemy(V.x + rnd(-6, 6), V.z + rnd(-6, 6), { kind: 'guard', gesture: 'talk' }));
    const list = await Promise.all(jobs);
    this.lookouts = list.slice(0, 2); this.inside = list[6];
    return list;
  }
  async reinforce(n) {
    const V = PLACES.village, jobs = [];
    for (let i = 0; i < n; i++) jobs.push(this.spawnEnemy(V.x - 40 + rnd(-20, 20), V.z - 110 + rnd(-8, 8), { kind: 'guard', acc: 0.8 }));
    const L = await Promise.all(jobs); const tgt = this.team.find((a) => !a.dead) || this.G.player;
    for (const e of L) { e.alert = 1; e.noise = tgt.pos.clone(); e.goTo(tgt.pos.x + rnd(-25, 25), tgt.pos.z + rnd(-25, 25), 3.8); e.mode = 'combat'; e.lastSeen = tgt.pos.clone(); e.lastSeenT = this.G.time; }
    this.say(HQ, `זיהוי תרמי: ${n} חמושים נוספים מגיעים מצפון הכפר.`);
  }
  // the helicopter that comes for the team
  heliIn() {
    const G = this.G, L = PLACES.lz, y0 = G.physics.groundAt(L.x, L.z, 1e9);
    this.heli = helicopter(); G.scene.add(this.heli); this.heliT = 0; this.heliY0 = y0;
    this.heli.position.set(L.x + 900, y0 + 60, L.z + 300);
    this.heliSnd = G.audio.loop('rotor');
    this.say(PILOT, 'עקרב, כאן עוף 6. שלוש דקות מנקודת החילוץ, נחיתה בעשן.');
  }
  updateHeli(dt) {
    if (!this.heli) return;
    const G = this.G, H = this.heli, L = PLACES.lz, T = new THREE.Vector3(L.x, this.heliY0 + (this.heliState === 'land' ? 0.05 : 12), L.z);
    this.heliT += dt; spinHeli(H, dt, 40);
    if (this.heliState === 'leave') { H.position.y += dt * 6; H.position.x += dt * 30; H.rotation.x = damp0(H.rotation.x, 0.15, dt); }
    else {
      const d = T.clone().sub(H.position), dist = d.length();
      if (dist > 1) { const sp = Math.min(55, dist * 0.6 + 3); H.position.addScaledVector(d.normalize(), Math.min(dist, sp * dt)); H.rotation.y = damp0(H.rotation.y, Math.atan2(-(L.x - H.position.x), -(L.z - H.position.z)) + Math.PI, dt); H.rotation.x = damp0(H.rotation.x, -Math.min(0.2, sp * 0.004), dt); }
      else { H.rotation.x = damp0(H.rotation.x, 0, dt); if (this.heliState !== 'land') this.heliState = 'hover'; }
    }
    this.heliSnd?.set(H.position.x, H.position.y, H.position.z, 0.9);
    // rotor wash
    if (H.position.y - this.heliY0 < 20 && Math.random() < 0.6) G.fx.puff(H.position.x + rnd(-8, 8), this.heliY0 + 0.3, H.position.z + rnd(-8, 8), 'sand', 2, 1.8, 7, 2.2, 0.3);
  }
  say(who, text, o) { this.G.radio.say(who, text, o); }
  later(sec, fn) { this.events.push({ t: this.t + sec, fn }); }
  setObj(text, target, o = {}) { this.obj = text; this.objTarget = target || null; this.G.hud.objective(this.def.title, text, o.quiet); }
  onEnemyDeath(a, from) {
    const G = this.G;
    if (from === 'player') { G.player.kills++; G.stats.kills++; }
    else if (from?.agent instanceof Teammate) from.agent.onKill?.();
    // the spotter / team react to your kills
    if (from === 'player' && this.spotter && Math.random() < 0.7) { const kinds = a.h.headshot ? ['ראש. ירייה מדהימה.', 'פגיעה בראש. נוטרל.', 'וואו. פגיעה נקייה.'] : ['פגיעה. הוא למטה.', 'נוטרל. מטרה הבאה.', 'פגיעה במרכז מסה.']; this.say(this.spotter.who, kinds[Math.floor(Math.random() * kinds.length)], { local: true }); }
    if (a.lookout && this.lookouts.every((l) => l.dead) && !this.flags.lookoutsDown) { this.flags.lookoutsDown = true; this.onLookoutsDown?.(); }
    // the village hears it
    for (const e of this.enemies) if (!e.dead && e.pos.distanceTo(a.pos) < 30) e.hear(a.pos, 30);
  }
  // an enemy sniper has started lining up a shot: someone calls it out once, with the direction
  onSniper(a) {
    const G = this.G, P = G.player, d = Math.round(a.pos.distanceTo(P.pos) / 10) * 10, dir = bearing(P.pos.x, P.pos.z, a.pos.x, a.pos.z);
    const who = this.spotter?.who || this.team.find((t) => !t.dead)?.who || HQ;
    this.say(who, `צלף! ${dir}, בערך ${d} מטר — חפש את הנצנוץ של הכוונת!`, { pri: true, local: !!this.spotter });
    G.hud.toast('צלף!', `${dir} · ${d} מ׳ — חפש נצנוץ`, 2.5);
  }
  // a counter-sniper turns up on the roof furthest north of the village
  async villageSniper() {
    const W = this.G.world, r = W.vill.roofs.slice().sort((a, b) => a.z - b.z)[0], R = PLACES.ridge;
    this.counter = await this.spawnSniper(r.x, r.z, r.y - 0.15, { face: Math.atan2(R.x - r.x, R.z - r.z) });
    return this.counter;
  }
  async spawnSniper(x, z, y, o = {}) {
    return this.spawnEnemy(x, z, { roof: true, y, view: 420, kind: 'guard', weapon: 'sniper', acc: 4, react: 1.2, gesture: 'look', ...o });
  }
  onTeamDeath(a) {
    this.say(HQ, `${a.M.short} נפגע אנוש.`, { pri: true });
    const alive = this.team.filter((t) => !t.dead && !t.offTeam).length;
    for (const t of this.team) if (!t.dead && t !== a) { t.bark('hurt', {}, { force: true }); break; }
    if (alive < (this.def.id === 'hawk' ? 2 : 1)) this.fail('הצוות ספג אבדות כבדות מדי.');
  }
  fail(why) { if (this.done) return; this.done = true; this.G.missionEnd(false, why); }
  win(why) { if (this.done) return; this.done = true; this.G.missionEnd(true, why); }
  update(dt) {
    this.t += dt;
    this.events = this.events.filter((e) => { if (this.t >= e.t) { e.fn(); return false; } return true; });
    this.updateHeli(dt);
    this.G.combatNear = this.enemies.some((e) => !e.dead && e.target);
    this.tick?.(dt);
  }
}
const damp0 = (a, b, dt) => THREE.MathUtils.damp(a, b, 2, dt);

// ======================================================================= 01 HAWK EYE (sniper)
export class HawkEye extends Mission {
  async start() {
    const G = this.G, W = G.world, R = W.spots.sniper, V = PLACES.village;
    this.stage = { x: 96, z: -520 };
    G.player.spawn(R.x - Math.sin(R.yaw) * 0.6, R.z - Math.cos(R.yaw) * 0.6, R.yaw + Math.PI, G.loadoutFor('sniper'));
    G.player.yaw = Math.atan2(-(V.x - R.x), -(V.z - R.z)); G.player.pitch = -0.04; G.player.stance = 2; G.player.zero = 350;
    // the spotter next to you
    const [owl] = await this.spawnTeam([TEAM[3]], [[R.x + Math.cos(R.yaw) * 1.4 - Math.sin(R.yaw) * 0.4, R.z - Math.sin(R.yaw) * 1.4 - Math.cos(R.yaw) * 0.4, R.yaw]], { weapons: ['dmr'] });
    this.spotter = owl; owl.order = 'hold'; owl.holdAt = { x: owl.pos.x, z: owl.pos.z }; owl.stance = 'crouch'; owl.view = 420; owl.acc = 1.1; owl.h.lookAt = new THREE.Vector3(V.x, V.h + 2, V.z); owl.offTeam = true;
    // the team in the wadi
    const ws = PLACES.wadi[1];
    await this.spawnTeam([TEAM[0], TEAM[1], TEAM[2], { ...TEAM[2], id: 'roi', short: 'רועי', call: 'עקרב 5', head: 'Male_Adult_06', voice: 2, pitch: 0.9, lines: TEAM[0].lines }],
      [[ws[0], ws[1]], [ws[0] + 1.5, ws[1] + 2], [ws[0] - 1.2, ws[1] + 4], [ws[0] + 0.8, ws[1] + 6]]);
    await this.spawnVillage();
    await this.spawnHostage();
    this.ground = this.team.filter((a) => a !== owl);
    this.leaderAgent = this.ground[0];
    // the team's route: wadi -> stage (wait for the lookouts) -> target compound gate -> breach
    const gate = W.spots.hvtGate, door = W.spots.hvtDoor;
    this.ground.forEach((a, i) => {
      const off = (i - 1.5) * 1.6;
      a.script = { i: 0, steps: [
        { go: [PLACES.wadi[2][0] + off, PLACES.wadi[2][1] + i], speed: 2.4, stance: 'stand' },
        { go: [this.stage.x + off, this.stage.z + i * 1.2], speed: 1.8, stance: 'crouch' },
        { wait: 'lookoutsDown', stance: 'crouch' },
        { go: [gate.x + gate.ox * 6 + off * 0.8, gate.z + gate.oz * 6 + i * 0.8], speed: 3.2, stance: 'crouch', r: 1.6 },
        { wait: 'breach', stance: 'crouch' },
      ] };
    });
    G.sky.set('dawn');
    // opening
    this.setObj('תצפת על הכפר והתכונן', [{ pos: new THREE.Vector3(PLACES.village.x, PLACES.village.h, PLACES.village.z) }]);
    this.later(1.5, () => this.say(HQ, 'נץ, כאן נשר. צוות עקרב יוצא מהוואדי. אתם העיניים שלהם. נשר, סוף.'));
    this.later(7, () => this.say(owl.who, 'שני תצפיתנים על הגגות בדרום־מזרח הכפר. טווח בערך 360. הכוונת מאופסת ל־350.', { local: true }));
    this.later(14, () => { this.setObj('חסל את שני התצפיתנים על הגגות', this.lookouts); this.say(this.leaderAgent.who, 'נץ, כאן עקרב. נגיע לנקודת ההמתנה בעוד שתי דקות. תנקה לנו את הגגות.'); });
    this.later(22, () => this.say(owl.who, 'טיפ: פלוס ומינוס מקרבים ומרחיקים בכוונת. Page Up/Down לאיפוס הכוונת.', { local: true }));
    this.onLookoutsDown = () => {
      this.say(owl.who, 'שני התצפיתנים למטה. הגגות נקיים.', { local: true });
      this.later(2.5, () => { this.say(this.leaderAgent.who, 'קיבלנו נץ, תודה. זזים למתחם.'); this.setObj('כסה על הצוות בדרך למתחם', this.ground); });
    };
  }
  tick(dt) {
    const G = this.G, gate = G.world.spots.hvtGate;
    // lookouts spot the team before they are down: the village is alerted early
    if (!this.flags.lookoutsDown && !this.flags.spotted) for (const l of this.lookouts) if (!l.dead && l.target && l.target !== G.playerProxy) { this.flags.spotted = true; this.say(this.leaderAgent.who, 'גילו אותנו! מגע! נץ, תוריד את התצפיתן!', { pri: true }); for (const e of this.enemies) e.hear(l.pos, 400); }
    // at the gate: breach
    if (this.flags.lookoutsDown && !this.flags.breach && this.ground.filter((a) => !a.dead).every((a) => a.script?.i >= 4 || !a.script)) {
      this.flags.breach = true; this.say(this.leaderAgent.who, 'בעמדה. פורצים בשלוש... שתיים... אחת!');
      this.later(2, () => this.breachIn());
    }
    // the fight after the breach: when the hostage is out and the village thinned, go to the LZ
    if (this.phase === 2 && this.t > this.exfilT && !this.flags.exfil) { this.flags.exfil = true; this.exfil(); }
    if (this.phase === 3) {
      const L = PLACES.lz, alive = this.ground.filter((a) => !a.dead), atLZ = alive.length && alive.every((a) => Math.hypot(a.pos.x - L.x, a.pos.z - L.z) < 14) && this.hostage.pos.distanceTo(new THREE.Vector3(L.x, this.hostage.pos.y, L.z)) < 14;
      if (atLZ && !this.heli) this.heliIn();
      if (this.heli && this.heliState === 'hover' && atLZ && !this.flags.land) { this.flags.land = true; this.heliState = 'land'; this.later(5, () => { this.say(PILOT, 'כולם על הסיפון. ממריאים.'); for (const a of [...alive, this.hostage]) a.h.setVisible(false); this.heliState = 'leave'; this.later(3, () => { this.say(HQ, 'עקרב בדרך הביתה עם החבילה. נץ, עבודה מצוינת. נשר, סוף.'); this.later(4, () => this.win('ד"ר מור חולץ בשלום וכל הצוות בדרך הביתה.')); }); }); }
    }
  }
  async breachIn() {
    this.later(18, () => this.villageSniper().then(() => this.say(this.spotter?.who || HQ, 'רגע... תנועה על גג בצפון הכפר. יש שם צלף. מצא אותו לפני שהוא מוצא אותנו.', { local: !!this.spotter })));
    const G = this.G, door = G.world.spots.hvtDoor, gate = G.world.spots.hvtGate;
    this.phase = 1; this.setObj('כסה על הצוות בזמן הפריצה', this.ground);
    G.alertNoise(new THREE.Vector3(gate.x, 5, gate.z), 60);
    G.fx.puff(gate.x, PLACES.village.h + 1, gate.z, 'smoke', 14, 1.2, 3, 2.5);
    G.audio.shot('sniper', gate.x, PLACES.village.h + 1, gate.z);
    this.ground.forEach((a, i) => { a.script = { i: 0, steps: [{ go: [door.x + door.ox * 3 + (i - 1.5), door.z + door.oz * 3 + (i % 2)], speed: 3.6, stance: 'stand', r: 1.5 }, { go: [door.x - door.ox * (1.5 + i * 0.6), door.z - door.oz * (1.5 + i * 0.6)], speed: 3.0, stance: 'stand', r: 1.0 }, { wait: 'never' }] }; });
    this.later(9, () => {
      if (this.inside && !this.inside.dead) this.inside.h.die(new THREE.Vector3(door.ox, 0, door.oz), this.ground[0].h, 'torso');
      this.say(this.ground[1].who, 'חדר נקי! יש לנו אותו! החבילה אצלנו!');
      this.hostage.state = 'follow'; this.hostage.leader = this.ground[0].h;
      this.phase = 2; this.exfilT = this.t + 10;
      for (const e of this.enemies) e.hear(new THREE.Vector3(gate.x, 4, gate.z), 400);
      this.later(4, () => this.reinforce(5));
      this.setObj('הכפר התעורר — חסל איומים על הצוות', this.enemies);
    });
  }
  exfil() {
    const L = PLACES.lz, g = this.G.world.spots.hvtGate;
    this.phase = 3; this.say(this.leaderAgent.who, 'נץ, יוצאים לנקודת החילוץ. תפתח לנו את הדרך מזרחה!');
    this.setObj('כסה על הצוות והחטוף בדרך לחילוץ', [{ pos: new THREE.Vector3(L.x, 0, L.z) }]);
    this.ground.forEach((a, i) => { a.script = { i: 0, steps: [{ go: [g.x + g.ox * 4, g.z + g.oz * 4], speed: 3.6 }, { go: [PLACES.village.x + 80, PLACES.village.z + 30 + i], speed: 4.2, fight: true }, { go: [L.x + (i - 1.5) * 2.5, L.z + (i % 2) * 2], speed: 4.0 }, { wait: 'never', stance: 'crouch' }] }; });
  }
}

// ======================================================================= 02 BREACH (commander / soldier)
export class Breach extends Mission {
  async start() {
    const G = this.G, W = G.world, V = PLACES.village;
    this.stage = { x: 96, z: -520 };
    const s = PLACES.wadi[2];
    G.player.spawn(s[0], s[1], Math.PI, G.loadoutFor(this.role));
    G.sky.set('dawn');
    const members = this.role === 'commander' ? [TEAM[1], TEAM[2], { ...TEAM[2], id: 'roi', short: 'רועי', call: 'עקרב 5', head: 'Male_Adult_06', voice: 2, pitch: 0.9, lines: TEAM[0].lines }] : [TEAM[0], TEAM[1], TEAM[2]];
    await this.spawnTeam(members, [[s[0] - 1.5, s[1] + 3], [s[0] + 1.5, s[1] + 4], [s[0] - 1, s[1] + 6]]);
    // Owl on the ridge with the sniper rifle: covers the team
    const R = W.spots.sniper, [owl] = await this.spawnTeam([TEAM[3]], [[R.x, R.z, R.yaw]], { weapons: ['sniper'] });
    owl.order = 'hold'; owl.holdAt = { x: R.x, z: R.z }; owl.view = 520; owl.acc = 3.2; owl.react = 1.2; owl.offTeam = true; owl.slot = 9;
    this.owl = owl; this.ground = this.team.filter((a) => a !== owl);
    await this.spawnVillage();
    await this.spawnHostage();
    G.commander = this.role === 'commander';
    if (!G.commander) {   // Avi leads: the team (and you) follow him
      const avi = this.ground[0]; this.leaderAgent = avi; G.leader = avi;
      avi.script = { i: 0, steps: [{ go: [this.stage.x, this.stage.z], speed: 1.8, stance: 'crouch' }, { wait: 'go1' }, { go: [W.spots.hvtGate.x + W.spots.hvtGate.ox * 6, W.spots.hvtGate.z + W.spots.hvtGate.oz * 6], speed: 3, stance: 'crouch' }, { wait: 'never' }] };
      this.ground.slice(1).forEach((a, i) => { a.slot = i; });
    } else this.leaderAgent = this.ground[0];
    this.setObj('התקדם עם הצוות לשולי הכפר', [{ pos: new THREE.Vector3(this.stage.x, 0, this.stage.z) }]);
    this.later(1, () => this.say(HQ, 'עקרב, כאן נשר. ינשוף בעמדה על הרכס. הכפר שקט, שני תצפיתנים על הגגות. בהצלחה.'));
    this.later(6, () => this.say(owl.who, 'עקרב, כאן ינשוף. יש לי עין על הגגות. תגידו מתי — ואני מוריד אותם.'));
    if (G.commander) this.later(11, () => this.say(this.ground[0].who, 'המפקד, מחכים לפקודה. T לפקודות.'));
  }
  tick(dt) {
    const G = this.G, P = G.player, gate = G.world.spots.hvtGate, door = G.world.spots.hvtDoor, L = PLACES.lz;
    const near = (p, r) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < r;
    if (this.phase === 0 && near(this.stage, 18)) {
      this.phase = 1; this.flags.go1 = true;
      this.say(this.owl.who, 'עקרב, אני מוריד את התצפיתנים. עכשיו.');
      this.later(3, () => { if (!this.lookouts[0].dead) this.lookouts[0].h.die(new THREE.Vector3(1, 0, 0), this.owl.h, 'head'); G.audio.shot('sniper', this.owl.pos.x, this.owl.pos.y + 1, this.owl.pos.z); });
      this.later(6, () => { if (!this.lookouts[1].dead) this.lookouts[1].h.die(new THREE.Vector3(1, 0, 0), this.owl.h, 'head'); G.audio.shot('sniper', this.owl.pos.x, this.owl.pos.y + 1, this.owl.pos.z); this.say(this.owl.who, 'שני התצפיתנים למטה. הדרך פתוחה.'); });
      this.later(9, () => this.setObj('הגע לשער המתחם', [{ pos: new THREE.Vector3(gate.x + gate.ox * 3, 0, gate.z + gate.oz * 3) }]));
    }
    if (this.phase === 1 && near(gate, 12)) { this.later(25, () => this.villageSniper()); this.phase = 2; this.setObj('פרוץ לבית וחלץ את החטוף (F ליד החטוף)', [{ pos: new THREE.Vector3(door.x, 0, door.z) }]); this.say(this.ground[0].who, 'אנחנו בשער. נכנסים איתך.'); for (const a of this.ground) { a.order = 'follow'; } }
    if (this.phase === 2 && this.hostage.state === 'captive' && P.pos.distanceTo(this.hostage.pos) < 2.2) G.hud.prompt('<b>F</b> שחרר את ד"ר מור');
    if (this.phase === 2 && this.hostage.state === 'captive' && P.pos.distanceTo(this.hostage.pos) < 2.2 && G.input.hit('KeyF')) {
      this.hostage.state = 'follow'; this.hostage.leader = P; this.phase = 3; G.hud.prompt('');
      G.radio.say({ name: 'ד"ר מור', human: this.hostage.h, voice: 6 }, 'תודה... תודה לאל. חשבתי שאף אחד לא יבוא.', { local: true });
      this.later(3, () => { this.say(HQ, 'עקרב, תנועה רבה בצפון הכפר. צאו משם עכשיו!'); this.reinforce(6); });
      for (const e of this.enemies) e.hear(this.hostage.pos, 300);
      this.setObj('הבא את החטוף לנקודת החילוץ', [{ pos: new THREE.Vector3(L.x, 0, L.z) }]);
      this.later(14, () => this.heliIn());
    }
    if (this.phase === 3 && this.heli && near(L, 16) && this.hostage.pos.distanceTo(new THREE.Vector3(L.x, this.hostage.pos.y, L.z)) < 16) {
      this.phase = 4; this.heliState = 'land'; this.setObj('עלו למסוק', [{ pos: new THREE.Vector3(L.x, 0, L.z) }]);
      this.later(6, () => { this.say(PILOT, 'כולם על הסיפון! ממריאים!'); this.win('ד"ר מור חולץ. הצוות בדרך הביתה.'); });
    }
  }
}

// ======================================================================= 03 THE DEPOT (soldier) - fast raid
// You lead three men into an enemy weapons depot: clear the yard, blow the warehouse door, clear the hall,
// grab what you like from the armoury, set the charge on the ammunition cache and get out before it goes.
export class Depot extends Mission {
  async start() {
    const G = this.G, W = G.world, S = W.spots, st = S.depotStart;
    G.player.spawn(st.x, st.z, Math.atan2(-(S.depotGate.x - st.x), -(S.depotGate.z - st.z)), G.loadoutFor(this.role));
    G.sky.set('dusk');
    W.depotLights?.forEach((l) => (l.visible = true));
    // the door that gets blown
    const D = S.depotDoor;
    this.door = new THREE.Mesh(new THREE.BoxGeometry(D.w, D.h, 0.08), new THREE.MeshStandardMaterial({ color: 0x4f5a4c, roughness: 0.55, metalness: 0.6 }));
    this.door.position.set(D.x, D.h / 2, D.z); this.door.castShadow = this.door.receiveShadow = true; G.scene.add(this.door);
    this.doorBox = G.physics.add(D.x, D.h / 2, D.z, D.w / 2, D.h / 2, 0.1, 0, { mat: 'metal' });
    // real weapons lying on the armoury tables
    this.guns = S.depotWeapons.map((w) => { const g = buildWeapon(w.id, false).group; g.position.set(w.x, w.y + 0.04, w.z); g.rotation.set(0, Math.PI / 2 + 0.15, Math.PI / 2, 'YXZ'); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.scene.add(g); return { ...w, g }; });
    // the team: you lead
    const sx = st.x, sz = st.z;
    await this.spawnTeam([TEAM[0], TEAM[1], TEAM[2]], [[sx - 2, sz + 2], [sx + 2, sz + 2.5], [sx, sz + 4]]);
    this.team.forEach((a, i) => { a.order = 'follow'; a.slot = i; });
    G.commander = true; G.leader = null; this.leaderAgent = this.team[0];
    // the enemy: towers, gate, yard, and the hall
    const jobs = [], X = PLACES.depot.x, Z = PLACES.depot.z;
    for (const t of S.depotTowers) jobs.push(this.spawnEnemy(t.x, t.z, { roof: true, y: t.y, view: 120, kind: 'guard', gesture: 'look', face: t.z > Z ? 0 : Math.PI, weapon: 'carbine' }));
    const g = S.depotGate;
    jobs.push(this.spawnEnemy(g.x - 2.5, g.z - 2, { kind: 'guard', gesture: 'talk', face: 0 }));
    jobs.push(this.spawnEnemy(g.x + 2.2, g.z - 2.6, { kind: 'guard', gesture: 'look', face: 0 }));
    jobs.push(this.spawnEnemy(X - 30, Z + 20, { kind: 'patrol', patrol: [[X - 30, Z + 20], [X - 30, Z - 22], [X + 30, Z - 22], [X + 30, Z + 20]], view: 70 }));
    for (const [yx, yz] of S.depotYard) jobs.push(this.spawnEnemy(yx, yz, { kind: 'guard', gesture: Math.random() < 0.5 ? 'talk' : 'look' }));
    this.outside = await Promise.all(jobs);
    this.snipers = await Promise.all([this.spawnSniper(X - 9, Z - 15, 6.9, { face: 0 }), this.spawnSniper(X + 95, Z - 75, null, { face: Math.atan2(-95, 75 + 70) })]);
    this.inside = await Promise.all(S.depotInside.map(([ix, iz]) => this.spawnEnemy(ix, iz, { kind: 'guard', view: 30, gesture: Math.random() < 0.5 ? 'nervous' : 'look', face: 0 })));
    // a jeep for the way back (or the way in, for the brave)
    G.vehicles.spawn('jeep', st.x + 7, st.z + 2, Math.atan2(g.x - st.x - 7, g.z - st.z - 2), { mission: true });
    this.setObj('התקרב למחסן הנשק ופרוץ לחצר', [{ pos: new THREE.Vector3(g.x, 0, g.z) }]);
    this.later(1.2, () => this.say(HQ, 'עקרב, כאן נשר. המחסן מולכם, 70 מטר. כ־20 חמושים, שני מגדלי שמירה. היכנסו, נקו והשמידו את מאגר התחמושת. נשר, סוף.'));
    this.later(8, () => this.say(this.team[0].who, 'אנחנו אחריך. תתחיל מהמגדלים — הם רואים הכי רחוק.'));
  }
  dispose() {
    const G = this.G; G.world.depotLights?.forEach((l) => (l.visible = false));
    if (this.door) G.scene.remove(this.door); G.physics.remove(this.doorBox);
    for (const g of this.guns || []) G.scene.remove(g.g);
  }
  takeWeapon(id) {
    const G = this.G, P = G.player, W = WEAPONS[id];
    G.vm.addWeapon(id, { primary: id, optic: W.optic });
    P.inv[0] = id; P.ammo[id] = { mag: W.mag, res: W.reserve }; P.cur = id; P.mode = 0; P.reloadT = 0; P.zoomIdx = 0; G.vm.equip(id);
    G.hud.toast(W.name, 'נשק חדש', 2);
  }
  blowDoor() {
    const G = this.G, D = G.world.spots.depotDoor, p = new THREE.Vector3(D.x, 1.1, D.z);
    G.scene.remove(this.door); G.physics.remove(this.doorBox); this.door = null;
    G.grenades.explode(p, 'player', 0.8, 5);
    for (const e of this.inside) e.hear(p, 60);
    this.breach.phase = 'enter'; this.breach.t0 = G.time;
    this.say(this.team[0].who, 'פריצה! פריצה! נכנסים!', { pri: true });
    this.later(9, () => { for (const a of this.team) { if (a.dead) continue; a.order = 'follow'; a.breach = null; } });
    this.phase = 3; this.setObj('נקה את המחסן', this.inside);
  }
  tick(dt) {
    const G = this.G, P = G.player, S = G.world.spots, D = S.depotDoor, near = (p, r) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < r;
    let prompt = '';
    // 0 -> 1: in the fight for the yard
    if (this.phase === 0 && (near(S.depotGate, 30) || this.outside.some((e) => !e.dead && e.target))) {
      this.phase = 1; this.setObj('נקה את החצר', this.outside);
      this.say(this.team[0].who, 'מגע! מגע! תפסו מחסה ותורידו אותם!', { pri: true });
    }
    // 1 -> 2: yard (nearly) clear, or you are already at the door
    if (this.phase === 1 && (this.outside.filter((e) => !e.dead).length <= 1 || near(D, 6))) {
      this.phase = 2; this.setObj('הנח מטען פריצה על דלת המחסן', [{ pos: new THREE.Vector3(D.x, 0, D.z + 0.6) }]);
      this.say(this.team[0].who, 'החצר נקייה. לדלת של המחסן — שים מטען ונפרוץ ביחד.');
    }
    // 2: plant the breaching charge
    if (this.phase === 2 && near({ x: D.x, z: D.z + 0.6 }, 2.4)) {
      prompt = '<b>F</b> הנח מטען פריצה';
      if (G.input.hit('KeyF')) {
        this.phase = 2.5; prompt = '';
        const team = this.team.filter((a) => !a.dead);
        this.breach = { door: D, team, phase: 'stack', ready: new Set(), t0: 0 };
        team.forEach((a) => { a.order = 'breach'; a.breach = this.breach; a.goal = null; });
        this.say(this.team[1].who, 'מטען מונח! התרחקו מהדלת!', { pri: true });
        G.audio.mech('magIn');
        this.setObj('התרחק מהדלת! פיצוץ בעוד 4 שניות', [{ pos: new THREE.Vector3(D.x, 0, D.z + 10) }]);
        [3, 2, 1].forEach((n, i) => this.later(1 + i, () => G.hud.toast(String(n), 'התרחק מהדלת', 0.9)));
        this.later(4, () => this.blowDoor());
      }
    }
    // 3: clear the hall; then the cache
    if (this.phase === 3 && this.inside.every((e) => e.dead)) {
      this.phase = 4; const c = S.depotCache;
      this.setObj('הנח מטען על מאגר התחמושת', [{ pos: new THREE.Vector3(c.x, 0, c.z + 1.4) }]);
      this.say(this.team[0].who, 'המחסן נקי! קח מה שאתה רוצה מהכלוב — ואז מטען על התחמושת.');
    }
    if (this.phase === 4 && near({ x: S.depotCache.x, z: S.depotCache.z + 1.4 }, 2.6)) {
      prompt = '<b>F</b> הנח מטען על התחמושת (45 שניות)';
      if (G.input.hit('KeyF')) {
        this.phase = 5; prompt = ''; this.boomT = this.t + 45; G.audio.mech('magIn');
        this.say(this.team[0].who, 'מטען מופעל! 45 שניות! כולם החוצה, לנקודת האיסוף!', { pri: true });
        this.team.forEach((a) => { a.order = 'follow'; a.script = null; });
        this.later(6, () => this.reinforceDepot());
      }
    }
    if (this.phase === 5) {
      const left = Math.max(0, Math.ceil(this.boomT - this.t)), E = S.depotExfil;
      if (left !== this._left) { this._left = left; this.setObj(`צא לנקודת האיסוף — פיצוץ בעוד ${left} שניות`, this._exT ||= [{ pos: new THREE.Vector3(E.x, 0, E.z) }], { quiet: left < 44 }); if (left <= 5 && left > 0) G.audio.click(1500, 0.3, 0.05); }
      if (this.t >= this.boomT) this.blowCache();
    }
    if (this.phase === 6 && near(S.depotExfil, 14)) { this.phase = 7; this.say(HQ, 'עקרב, ראינו את הפיצוץ מכאן. המחסן הושמד. עבודה מעולה — חזרו הביתה.'); this.later(4, () => this.win('מחסן הנשק הושמד וכל הצוות יצא.')); }
    // anytime: the armoury tables and the ammo boxes
    if (this.phase >= 3 && !prompt) {
      for (const w of this.guns) if (near(w, 1.6) && P.inv[0] !== w.id) { prompt = `<b>F</b> קח ${WEAPONS[w.id].name}`; if (G.input.hit('KeyF')) this.takeWeapon(w.id); break; }
      if (!prompt) for (const a of S.depotAmmo) if (near(a, 1.8)) { prompt = '<b>F</b> מלא תחמושת ורימונים'; if (G.input.hit('KeyF')) { for (const id of P.inv) P.ammo[id].res = WEAPONS[id].reserve; P.grenades = Math.max(P.grenades, 4); G.hud.toast('תחמושת מלאה', '4 רימונים', 1.5); G.audio.mech('magIn'); } break; }
    }
    G.hud.prompt(prompt);
  }
  async reinforceDepot() {
    const G = this.G, N = G.world.spots.depotNorthGate, jobs = [];
    for (let i = 0; i < 6; i++) jobs.push(this.spawnEnemy(N.x + rnd(-3, 3), N.z - 20 - i * 2, { kind: 'guard', acc: 0.8 }));
    const L = await Promise.all(jobs);
    for (const e of L) { e.alert = 1; e.noise = G.player.pos.clone(); e.goTo(PLACES.depot.x + rnd(-20, 20), PLACES.depot.z + rnd(0, 25), 4); e.mode = 'combat'; e.lastSeen = G.player.pos.clone(); e.lastSeenT = G.time; }
    this.say(HQ, 'עקרב, שני טנדרים עם חמושים נכנסים מהשער הצפוני! צאו משם!', { pri: true });
  }
  blowCache() {
    const G = this.G, c = G.world.spots.depotCache, p = new THREE.Vector3(c.x, 1, c.z);
    this.phase = 6;
    G.grenades.explode(p, 'player', 2.2, 16);
    // the roof goes: fireballs above the warehouse, secondary blasts, then a column of black smoke
    G.fx.explosion(p.clone().setY(8), 2.5);
    [0.5, 1.1, 1.8, 2.6, 3.5].forEach((t, i) => this.later(t, () => { const q = p.clone().add(new THREE.Vector3(rnd(-8, 8), i % 2 ? rnd(0, 2) : rnd(7, 10), rnd(-6, 4))); G.fx.explosion(q, 1.6); G.audio.boom(q.x, q.y, q.z, 1.2); G.shake = Math.max(G.shake || 0, 0.6); }));
    for (let i = 0; i < 40; i++) this.later(1 + i * 0.6, () => { G.fx.puff(p.x + rnd(-5, 5), 8 + rnd(0, 3), p.z + rnd(-4, 4), 'soot', 5, 3.2, 1.2, 9, 2.4); if (i < 25) G.fx.puff(p.x + rnd(-4, 4), 7.5, p.z + rnd(-3, 3), 'fire', 3, 1.6, 1.5, 0.9, 2.5); });
    const E = G.world.spots.depotExfil; this.setObj('הגע לנקודת האיסוף', [{ pos: new THREE.Vector3(E.x, 0, E.z) }]);
    this.say(this.team.find((a) => !a.dead)?.who || HQ, 'וואו! זה היה גדול! לנקודת האיסוף!', { pri: true });
  }
}

// ======================================================================= FOB free roam
export class BaseRoam extends Mission {
  async start() {
    const G = this.G, W = G.world, s = W.spots.spawnBase;
    G.player.spawn(s.x, s.z, s.yaw, G.loadoutFor('soldier'));
    G.sky.set('morning');
    const pos = [[-38, 34, 0.5, 'talk'], [-36.5, 35.2, 3.6, 'talk'], [22, -42, 1.2, 'look'], [-30, -16, 2, 'idle']];
    const L = await this.spawnTeam(TEAM, pos.map((p) => [p[0], p[1], p[2]]));
    L.forEach((a, i) => { a.order = 'hold'; a.holdAt = { x: pos[i][0], z: pos[i][1] }; a.h.gesture = pos[i][3] === 'idle' ? null : pos[i][3]; a.h.faceYaw = pos[i][2]; a.roam = true; });
    this.talked = new Set();
    this.tt = [L[0]]; this.tried = new Set();
    this.setObj('סייר בבסיס ודבר עם חברי הצוות (F)', this.tt);
    this.later(1.5, () => this.say(HQ, 'בוקר טוב, בסיס גדעון. תדריך למבצע "חרב השחר" בשעה 2100 בחדר המבצעים.'));
    // practice targets on the range (north-east)
    this.range = [];
  }
  tick() {
    const G = this.G, P = G.player;
    let near = null; for (const a of this.team) if (a.pos.distanceTo(P.pos) < 2.6) near = a;
    if (near) { G.hud.prompt(`<b>F</b> דבר עם ${near.M.short}`); if (G.input.hit('KeyF')) { const L = TALK[near.M.id]; const i = (near.talkI = ((near.talkI ?? -1) + 1) % L.length); G.radio.say({ ...near.who }, L[i], { local: true, pri: true }); near.h.lookAt = G.camera.position.clone(); this.talked.add(near.M.id); if (this.talked.size >= 4 && !this.flags.allTalked) { this.flags.allTalked = true; this.setObj('דיברת עם כל הצוות. עכשיו נסה את כלי הרכב: ג׳יפ, מסוק ומטוס (F ליד הדלת)', this.tt); } } }
    else G.hud.prompt('');
    // the marker always points at the next thing to do: the nearest teammate you haven't talked to, then an untried vehicle
    const pick = (list) => list.reduce((b, a) => (!b || a.pos.distanceTo(P.pos) < b.pos.distanceTo(P.pos) ? a : b), null);
    if (P.vehicle) this.tried.add(P.vehicle.type === 'police' || P.vehicle.type === 'mrap' ? 'jeep' : P.vehicle.type);
    if (!this.flags.allTalked) this.tt[0] = pick(this.team.filter((a) => !this.talked.has(a.M.id))) || this.tt[0];
    else if (!this.flags.allTried) {
      const left = G.vehicles.list.filter((v) => !v.dead && !this.tried.has(v.type === 'police' || v.type === 'mrap' ? 'jeep' : v.type));
      if (!left.length) { this.flags.allTried = true; this.setObj('מוכן. בחר משימה מהתפריט (Esc) כשתרצה.'); G.hud.toast('אימון הושלם', 'נהגת, טסת ודיברת עם הצוות', 3); }
      else if (!P.vehicle) this.tt[0] = pick(left);
    }
  }
}
const TALK = {
  avi: ['הלילה יוצאים. תבדוק את הציוד פעמיים — פעם אחת בשבילך ופעם בשביל מי שלידך.', 'ד"ר מור מחכה לנו. אף אחד לא נשאר מאחור, אף פעם.', 'אחרי המבצע - שקשוקה אצלי. אתה מוזמן.'],
  dana: ['שמעת? אומרים שהמסוק של מיכל הכי מהיר בגזרה. לא שזה משנה לי, אני תמיד ראשון בכל מקרה.', 'ראית את הכובע החדש שלי? אמרתי לכולם שקניתי אותו בשוק בפריז... סתם, הזמנתי באינטרנט.', 'דלת ראשונה שלי. תמיד.'],
  yoni: ['...', 'המקלע נקי. אני נקי. אנחנו מוכנים.', 'תשמור על הגב של שועל. הוא רץ מהר מדי.'],
  omer: ['רוח של 3 קשר ממערב הבוקר. בערב זה יתהפך — תזכור את זה כשאתה על הרכס.', 'מכיר את החוק? טווח, רוח, נשימה. בדיוק בסדר הזה.', 'בין משמרות אני פותר תרגילים באינפי. מרגיע אותי.'],
};
// ======================================================================================= the open world
// Six enemy positions across the map. Each is populated when you come within a few hundred metres, and is cleared
// when everyone there is down. The objective always points at the position you are working on (the nearest one
// otherwise), says what is waiting there and how to take it. You can respawn at the base; cleared stays cleared.
export class OpenWorld extends Mission {
  async start() {
    const G = this.G, W = G.world, S = W.spots, s = S.spawnBase;
    G.player.spawn(s.x, s.z, s.yaw, G.loadoutFor('operator'));
    G.sky.set('morning');
    const pos = [[s.x - 2, s.z + 3], [s.x + 2, s.z + 3.5], [s.x - 3, s.z + 6], [s.x + 3, s.z + 6.5]];
    await this.spawnTeam(TEAM, pos);
    this.team.forEach((a, i) => { a.order = 'follow'; a.slot = i; });
    G.commander = true; G.leader = null;
    const V = PLACES.village, D = PLACES.depot, C = PLACES.camp, Rd = PLACES.radar, Rg = PLACES.ridge;
    this.zones = [
      { id: 'cp', name: 'המחסום בכביש', x: -4, z: -298, r: 40, act: 380, n: 6, hint: 'מחסום קטן על הכביש צפונה, כ־6 חמושים מאחורי שקי חול. אפשר לנסוע עד 200 מ׳ ולהמשיך ברגל, או לצלוף מהדיונות.' },
      { id: 'camp', name: 'מחנה המחבלים', x: C.x, z: C.z, r: 50, act: 420, n: 9, hint: 'מחנה במדבר המערבי: אוהלים, טנדרים ומגדל שמירה. כ־9 חמושים. הורד קודם את השומר במגדל בסנייפר.' },
      { id: 'depot', name: 'מחסן הנשק', x: D.x, z: D.z, r: 60, act: 420, n: 12, hint: 'חצר מוקפת חומה עם שני מגדלים וצלף על הגג. כ־12 חמושים. תקוף מהשער הדרומי, עם הצוות.' },
      { id: 'radar', name: 'עמדת האנטנה', x: Rd.x, z: Rd.z, r: 45, act: 650, n: 7, hint: 'על הגבעות במזרח. במגדל יש צלף — חפש נצנוץ, תפוס מחסה וענה לו בסנייפר מ־300 מ׳.' },
      { id: 'ridge', name: 'קן הצלפים ברכס', x: Rg.x, z: Rg.z, r: 35, act: 700, n: 3, hint: 'שני צלפים ותצפיתן על הרכס המערבי. הם רואים רחוק — התקדם ממחסה למחסה, או צלוף בהם מ־500 מ׳.' },
      { id: 'village', name: 'כפר סאחל', x: V.x, z: V.z, r: 130, act: 480, n: 15, hint: 'המעוז הגדול: כ־15 חמושים בין הבתים ושני תצפיתנים על הגגות. הורד את התצפיתנים מרחוק ואז היכנס עם הצוות.' },
    ];
    this.sandbox = !!this.def.sandbox; this.roamers = []; this.roamT = 40;
    // the open world: also the town quarter, with hostages in the apartment block and in the houses
    if (this.sandbox && W.buildings?.length) {
      const [T, H1, H2] = W.buildings;
      this.zones.push({ id: 'tower', name: 'מגדל המגורים', x: T.cx, z: T.cz, y: T.Y0, r: 26, act: 330, n: 32, lazy: true, blds: [T] });
      this.zones.push({ id: 'houses', name: 'הבתים ברחוב הראשי', x: (H1.cx + H2.cx) / 2, z: H1.cz, y: H1.Y0, r: 26, act: 330, n: 12, lazy: true, blds: [H1, H2] });
      const [, , , T2, H3, H4] = W.buildings;
      if (T2) this.zones.push({ id: 'tower2', name: 'הבניין הדרומי', x: T2.cx, z: T2.cz, y: T2.Y0, r: 26, act: 330, n: 26, lazy: true, blds: [T2] });
      if (H3 && H4) this.zones.push({ id: 'houses2', name: 'הבתים מעבר לרחוב', x: (H3.cx + H4.cx) / 2, z: H3.cz, y: H3.Y0, r: 26, act: 330, n: 12, lazy: true, blds: [H3, H4] });
    }
    if (this.sandbox) for (const z of this.zones) if (['cp', 'camp', 'depot', 'radar'].includes(z.id)) { z.hostages = { cp: 2, camp: 3, depot: 3, radar: 2 }[z.id]; z.hint += ` מחזיקים שם ${z.hostages} חטופים — חסל את השומרים שלידם ושחרר אותם (F).`; }
    for (const z of this.zones) { z.state = 'idle'; z.list = []; }
    this.stage = { x: V.x + 40, z: V.z + 170 };   // the village's lookouts face the south (where you come from)
    await this.spawnReserves();
    if (this.sandbox) {
      await this.spawnGuards(); this.attackT = window.__test ? 1e9 : 300; this.attack = null;
      this.cleared = 0; this.tObj = 0; this.setObj('', null, { quiet: true });
      this.ops = new Ops(G, this); this.ops.pendingIntro = true;
      return;
    }
    this.cleared = 0; this.tObj = 0; this.setObj('צא מהבסיס לעבר היעד הראשון', null);
    this.later(1.2, () => this.say(HQ, 'עקרב, כאן נשר. שטח הפעולה פתוח לפניכם: שש עמדות אויב מסומנות לכם במפה. בחרו סדר, נקו אותן אחת אחת. נשר, סוף.'));
    this.later(6, () => this.say(this.team[0].who, 'הג׳יפים בחניה מאחורינו. רוצה שאחד מאיתנו ינהג — תגיד (פקודה 8).'));
    this.pickNext(true);
  }
  // squads waiting at the base: walk up to one (F) and his squad joins you; order 9 calls the next one from anywhere
  async spawnReserves() {
    const N = [['גיל', 'Male_Adult_06'], ['נדב', 'Male_Adult_01'], ['תומר', 'Male_Adult_09'], ['אורי', 'Male_Adult_02'], ['שחר', 'Male_Adult_10'], ['איתי', 'Male_Adult_03'], ['רון', 'Male_Adult_12'], ['אלון', 'Male_Adult_05'], ['יואב', 'Male_Adult_04'],
      ['עידו', 'Male_Adult_08'], ['ליאור', 'Male_Adult_14'], ['עמית', 'Male_Adult_06'], ['בן', 'Male_Adult_02'], ['אסף', 'Male_Adult_09'], ['דניאל', 'Male_Adult_12'], ['יונתן', 'Male_Adult_01'], ['אביב', 'Male_Adult_10'], ['רועי', 'Male_Adult_05']];
    // the big base: six squads waiting (in the open world); the campaign keeps its three
    const C = [[-30, 32, 'נמר'], [-12, -32, 'זאב'], [18, 4, 'נחש']].concat(this.def.sandbox ? [[-120, -15, 'נשר'], [-120, 20, 'דוב'], [100, 40, 'ברק']] : []);
    this.reserves = []; let k = 0;
    for (const [cx, cz, call] of C) {
      const ms = [0, 1, 2].map((i) => { const [nm, head] = N[k]; return { id: 'r' + k, name: nm, short: nm, call: `${call} ${i + 1}`, role: 'לוחם', head, voice: k % 4, pitch: 0.85 + (k++ % 4) * 0.08, rate: 1, lines: TEAM[k % 4].lines }; });
      const pos = ms.map((_, i) => [cx + Math.cos(i * 2.1) * 1.4, cz + Math.sin(i * 2.1) * 1.4]);
      const list = await this.spawnTeam(ms, pos, { reserve: true, weapons: ['carbine', 'carbine', 'dmr'] });
      const g = { name: call, x: cx, z: cz, list, joined: false };
      for (const a of list) { a.reserve = g; a.order = 'hold'; a.holdAt = { x: a.pos.x, z: a.pos.z }; a.home = { x: a.pos.x, z: a.pos.z }; a.holdFace = null; a.h.faceYaw = Math.atan2(cx - a.pos.x, cz - a.pos.z); a.h.gesture = Math.random() < 0.6 ? 'talk' : 'look'; }
      this.reserves.push(g);
    }
  }
  // soldiers on the base's towers: they watch the desert and fire on whoever comes at the walls. One who falls is
  // replaced after a while
  async spawnGuards() {
    const T = this.G.world.spots.baseTowers || []; if (!T.length) return;
    const heads = ['Male_Adult_03', 'Male_Adult_08', 'Male_Adult_14', 'Male_Adult_04', 'Male_Adult_10'];
    const ms = T.map((t, i) => ({ id: 'g' + i, name: 'שומר', short: 'שומר', call: `מגדל ${i + 1}`, role: 'שומר', head: heads[i % heads.length], voice: i % 4, pitch: 0.9, rate: 1, lines: TEAM[i % 4].lines }));
    const list = await this.spawnTeam(ms, T.map((t) => [t.x, t.z]), { reserve: true, weapons: T.map((_, i) => (i % 2 ? 'dmr' : 'carbine')) });
    this.guards = list;
    list.forEach((a, i) => this.postGuard(a, T[i]));
  }
  postGuard(a, t) {
    const out = Math.atan2(t.x, t.z);   // looking out, away from the middle of the base
    a.h.pos.set(t.x, t.y + 0.12, t.z); a.guard = t; a.order = 'hold'; a.holdAt = { x: t.x, z: t.z }; a.holdFace = out; a.h.faceYaw = out; a.offTeam = true;
    a.h.onDeath = () => this.later(120, async () => { if (this.done) return; const [n] = await this.spawnTeam([a.M], [[t.x, t.z]], { reserve: true, weapons: [a.weapon || 'carbine'] }); this.guards[this.guards.indexOf(a)] = n; this.postGuard(n, t); });
  }
  // an attack on the base: groups of gunmen come out of the desert from one side and storm the walls. The towers,
  // the squads at the base and you hold them off
  async baseAttack(side) {
    const G = this.G, R = G.world.baseRect || { X0: -150, X1: 150, Z0: -130, Z1: 135 };
    side ??= ['north', 'east', 'west'][Math.floor(Math.random() * 3)];
    const dir = { north: [0, -1], east: [1, 0], west: [-1, 0], south: [0, 1] }[side], name = { north: 'מצפון', east: 'ממזרח', west: 'ממערב', south: 'מדרום' }[side];
    const gate = side === 'north' ? [0, R.Z0 - 8] : side === 'east' ? [R.X1 + 8, -20] : side === 'west' ? [R.X0 - 8, 10] : [-19, R.Z1 + 8];
    const A = this.attack = { side, list: [], t0: G.time };
    if (!G.quiet) G.hud.toast('⚠️ הבסיס מותקף!', `חמושים מתקרבים ${name} — לעמדות!`, 5); G.audio.ui?.('objective');
    this.say(HQ, `כל הכוחות, כאן נשר: כוח אויב מתקרב לבסיס ${name}. לעמדות, להחזיק את החומה!`, { pri: true });
    if (!window.__test) { const S = G.audio.siren?.(); if (S) { S.set?.(0, 6, 0, false); setTimeout(() => S.stop(), 9000); } }
    const n = window.__test ? 6 : 10 + Math.floor(Math.random() * 5), groups = window.__test ? 2 : 4;
    for (let gI = 0; gI < groups; gI++) {
      const spread = (gI - (groups - 1) / 2) * 70, D = 330 + Math.random() * 60;
      const x0 = gate[0] + dir[0] * D + (dir[1] ? spread : 0), z0 = gate[1] + dir[1] * D + (dir[0] ? spread : 0);
      const wx = gate[0] + dir[0] * 25 + (dir[1] ? spread * 0.4 : 0), wz = gate[1] + dir[1] * 25 + (dir[0] ? spread * 0.4 : 0);
      const L = await Promise.all(Array.from({ length: Math.ceil(n / groups) }, (_, i) => this.spawnEnemy(x0 + (i % 3) * 2, z0 + Math.floor(i / 3) * 2, { kind: 'patrol', patrol: [[x0, z0], [wx, wz], [gate[0] - dir[0] * 30, gate[1] - dir[1] * 30], [0, 0]], speed: 3.8, wait: 0.3, view: 160, weapon: i % 4 === 3 ? 'dmr' : 'carbine' })));
      for (const e of L) { e.attacker = true; e.alert = 1; } A.list.push(...L);
    }
    G.warmShaders?.();
    return A;
  }
  updateAttack(dt) {
    const G = this.G, P = G.player;
    if (!this.attack) {
      if ((this.attackT -= dt) > 0) return;
      // only while you're within reach of the base (otherwise it waits)
      if (Math.hypot(P.pos.x, P.pos.z) > 1400 || this.ops?.active || this.ops?.busy) { this.attackT = 30; return; }
      this.attackT = 420 + Math.random() * 240; this.baseAttack(); return;
    }
    const A = this.attack, left = A.list.filter((e) => !e.dead);
    if (!A.marked && A.list.length) { A.marked = true; this.setObj(`הגנה על הבסיס: ${left.length} חמושים`, A.list, { quiet: true }); }
    if (A.left !== left.length) { A.left = left.length; if (left.length) this.setObj(`הגנה על הבסיס: נותרו ${left.length} חמושים`, left, { quiet: true }); }
    if (A.list.length && !left.length) {
      this.attack = null; this.setObj('', null, { quiet: true }); this.resupply();
      if (!G.quiet) G.hud.toast('✓ ההתקפה נהדפה', 'הבסיס מאובטח · תחמושת מולאה', 4); G.audio.ui?.('objective');
      this.say(HQ, 'כאן נשר: ההתקפה נהדפה. כל הכבוד, חזרה לשגרה.');
    }
  }
  recruit(g, from) {
    const G = this.G; if (g.joined) return; g.joined = true;
    const live = g.list.filter((a) => !a.dead);
    for (const a of live) { a.reserve = null; a.order = 'follow'; a.slot = this.team.length; a.settled = null; a.goal = null; a.holdFace = null; a.h.gesture = null; a.stop?.(); this.team.push(a); }
    // called from far away: they come out to you (a few seconds' drive), arriving behind you
    if (from === 'radio' && live.length && G.player.pos.distanceTo(live[0].pos) > 150) {
      this.say(live[0].who, `כאן ${g.name}, שמענו. יוצאים אליכם — 20 שניות.`);
      this.later(20, () => { const P = G.player, b = P.yaw; live.forEach((a, i) => { if (a.dead) return; const x = P.pos.x + Math.sin(b) * (30 + i * 2) + (i - 1) * 2.5, z = P.pos.z + Math.cos(b) * (30 + i * 2); a.h.setPos(x, z, b + Math.PI); a.settled = null; a.goal = null; }); this.say(live[0].who, 'הגענו, אנחנו מאחוריך.'); });
    } else if (live.length) this.say(live[0].who, ['מצטרפים! אנחנו איתך.', 'קיבלתי, החוליה שלי איתך.', 'סוף סוף קצת אקשן. הולכים.'][Math.floor(Math.random() * 3)], { local: from !== 'radio' });
    G.hud.toast(`חוליית ${g.name} הצטרפה`, `${this.team.filter((a) => !a.dead).length} לוחמים בצוות`, 2.5); G.audio.ui?.('objective');
  }
  // the squads menu: send one to you by car (they drive out and get out beside you) or on foot
  sendSquad(g, byCar) {
    const G = this.G, V = G.vehicles, P = G.player; if (!g || g.joined || g.coming) return false;
    const live = g.list.filter((a) => !a.dead); if (!live.length) return false;
    if (live[0].pos.distanceTo(P.pos) < 60) { this.recruit(g, 'walk'); return true; }   // they are right here
    if (!byCar) { this.recruit(g, 'radio'); return true; }
    let v = V.list.find((c) => c.kind === 'car' && c.type !== 'mrap' && !c.dead && !c.ai && V.cur !== c && c.seats.length >= live.length && c.seats.every((s) => !s.occ && !s.res) && c.pos.distanceTo(live[0].pos) < 140);
    if (!v) v = V.spawn('jeep', g.x + 5, g.z + 5, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), { mission: true });
    g.coming = true;
    live.forEach((a, i) => { a.stop(); V.seatIn(a, v, v.seats[i]); });
    v.start(); v.ai = { driver: live[0], mode: 'deliver', t: 0, onArrive: (car, late) => {
      const P2 = G.player.pos;
      for (const a of live) if (a.seatedIn === car) V.unseat(a, false);
      if (late) live.forEach((a, i) => { if (!a.dead) a.h.setPos(P2.x + 8 + i * 1.5, P2.z + 8); });   // stuck on the way: they made it on foot
      g.coming = false; this.recruit(g, 'car'); this.say(live[0].who, ['הגענו! יורדים.', 'פה. החוליה איתך.', 'עצרנו לידך — אנחנו בפנים.'][Math.floor(Math.random() * 3)], { local: true });
    } };
    this.say(live[0].who, `כאן ${g.name}. עולים על ${v.name} ויוצאים אליך.`);
    G.hud.toast(`חוליית ${g.name} בדרך`, `ב${v.name} · ${Math.round(live[0].pos.distanceTo(P.pos))} מ׳ ממך`, 2.5);
    return true;
  }
  // the squads menu: this squad leaves you and goes back to its place at the base
  dismissSquad(g) {
    const G = this.G, V = G.vehicles; if (!g || !(g.joined || g.coming)) return false;
    const live = g.list.filter((a) => !a.dead);
    for (const a of live) {
      if (a.seatedIn) { const v = a.seatedIn; if (v.ai?.driver === a) { v.ai = null; v.stop(); } V.unseat(a, true); }
      if (a.board) { a.board.seat.res = null; a.board = null; }
      const i = this.team.indexOf(a); if (i >= 0) this.team.splice(i, 1);
      a.reserve = g; a.order = 'hold'; a.returning = false; a.settled = null; a.goal = null; a.path = null; a.target = null;
      a.holdAt = { x: a.home?.x ?? g.x, z: a.home?.z ?? g.z }; a.holdRun = false; a.holdFace = null;
    }
    // a car still on its way to you turns back with them
    for (const v of V.list) if (v.ai?.mode === 'deliver' && g.list.includes(v.ai.driver)) v.ai = null;
    g.joined = false; g.coming = false;
    this.team.forEach((a, i) => { a.slot = i; a.settled = null; });
    if (live[0]) this.say(live[0].who, ['קיבלתי, חוזרים לבסיס.', 'הבנתי, אנחנו מתנתקים. בהצלחה.', 'חוזרים הביתה. תקרא אם צריך.'][Math.floor(Math.random() * 3)], { local: live[0].pos.distanceTo(G.player.pos) < 20 });
    G.hud.toast(`חוליית ${g.name} עזבה`, `${this.team.filter((a) => !a.dead).length} לוחמים בצוות`, 2.5);
    return true;
  }
  callReserve() { const g = this.reserves?.find((r) => !r.joined && r.list.some((a) => !a.dead)); if (!g) { this.G.hud.toast('אין עוד חוליות בבסיס', '', 2); return; } this.recruit(g, 'radio'); }
  // free play: armed patrols wander the desert, a few at a time, out of sight of you
  async spawnRoamers() {
    const G = this.G, P = G.player.pos;
    for (let n = 0; n < 12; n++) {
      const a = Math.random() * Math.PI * 2, d = 240 + Math.random() * 120, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (Math.abs(x) > 900 || Math.abs(z) > 900 || (Math.abs(x) < 180 && z > -170 && z < 170)) continue;
      const tx = P.x + (Math.random() - 0.5) * 120, tz = P.z + (Math.random() - 0.5) * 120;
      const L = await Promise.all([0, 1, 2].map((i) => this.spawnEnemy(x + i * 1.8, z + i * 1.2, { kind: 'patrol', patrol: [[x, z], [tx, tz], [x + (tx - x) * 0.5 + 60, z + (tz - z) * 0.5]], view: 110 })));
      this.roamers.push(...L.flat()); return;
    }
  }
  // populate a position (the avatars are already loaded, this is quick)
  async populate(z) {
    z.state = 'loading'; const W = this.G.world, S = W.spots, j = [], E = (x, zz, o) => j.push(this.spawnEnemy(x, zz, o));
    if (z.id === 'cp') {
      E(-1, -292, { kind: 'guard', gesture: 'talk', face: Math.PI }); E(1.2, -293, { kind: 'guard', gesture: 'look', face: Math.PI });
      E(-11, -291, { kind: 'guard', gesture: 'look', face: Math.PI, view: 140 }); E(8, -308, { kind: 'guard', gesture: 'talk' });
      E(-8, -302, { kind: 'guard', gesture: 'nervous' }); E(-4, -270, { kind: 'patrol', patrol: [[-4, -262], [-6, -330], [-14, -300]], view: 90 });
    } else if (z.id === 'camp') {
      const C = S.camp; E(C.tower.x, C.tower.z, { roof: true, y: C.tower.y, view: 200, kind: 'guard', gesture: 'look', face: 0.8 });
      E(C.x - 4, C.z - 3, { kind: 'guard', gesture: 'talk' }); E(C.x - 2.5, C.z - 4.5, { kind: 'guard', gesture: 'talk' }); E(C.x + 10, C.z + 4, { kind: 'guard', gesture: 'look' });
      E(C.x + 2, C.z + 8, { kind: 'guard', gesture: 'nervous' }); E(C.x - 15, C.z + 6, { kind: 'guard', gesture: 'look' }); E(C.x - 5, C.z - 18, { kind: 'guard', gesture: 'idle' });
      E(C.x + 25, C.z + 20, { kind: 'patrol', patrol: [[C.x + 25, C.z + 20], [C.x - 25, C.z + 24], [C.x - 28, C.z - 22], [C.x + 26, C.z - 24]], view: 90 });
      E(C.x - 20, C.z - 10, { kind: 'guard', gesture: 'look', weapon: 'dmr', view: 160 });
    } else if (z.id === 'depot') {
      const X = PLACES.depot.x, Z = PLACES.depot.z, g = S.depotGate;
      for (const t of S.depotTowers) E(t.x, t.z, { roof: true, y: t.y, view: 140, kind: 'guard', gesture: 'look', face: t.z > Z ? 0 : Math.PI });
      E(g.x - 2.5, g.z - 2, { kind: 'guard', gesture: 'talk', face: 0 }); E(g.x + 2.2, g.z - 2.6, { kind: 'guard', gesture: 'look', face: 0 });
      for (const [yx, yz] of S.depotYard.slice(0, 5)) E(yx, yz, { kind: 'guard', gesture: Math.random() < 0.5 ? 'talk' : 'look' });
      E(X - 30, Z + 20, { kind: 'patrol', patrol: [[X - 30, Z + 20], [X - 30, Z - 22], [X + 30, Z - 22], [X + 30, Z + 20]], view: 70 });
      for (const [ix, iz] of S.depotInside.slice(0, 2)) E(ix, iz, { kind: 'guard', view: 30, gesture: 'nervous' });
      j.push(this.spawnSniper(X - 9, Z - 15, 6.9, { face: 0 }));
    } else if (z.id === 'radar') {
      const R = S.radar; j.push(this.spawnSniper(R.tower.x, R.tower.z, R.tower.y, { face: Math.atan2(-R.x, -R.z) }));
      E(R.x + 5, R.z - 5, { kind: 'guard', gesture: 'talk' }); E(R.x + 6.5, R.z - 3.5, { kind: 'guard', gesture: 'talk' }); E(R.x - 6, R.z + 7, { kind: 'guard', gesture: 'look' });
      E(R.x - 9, R.z + 1, { kind: 'guard', gesture: 'idle' }); E(R.x + 2, R.z + 4, { kind: 'guard', gesture: 'nervous' });
      E(R.x + 16, R.z + 4, { kind: 'patrol', patrol: [[R.x + 16, R.z], [R.x, R.z + 16], [R.x - 16, R.z], [R.x, R.z - 16]], view: 90 });
    } else if (z.id === 'ridge') {
      const N = S.sniper, f = Math.atan2(-N.x, -N.z);
      j.push(this.spawnSniper(N.x, N.z, N.y, { face: f })); j.push(this.spawnSniper(N.x + 9, N.z + 6, null, { face: f + 0.3 }));
      E(N.x - 4, N.z - 3, { kind: 'guard', gesture: 'look', face: f, view: 220, weapon: 'dmr' });
    } else if (z.id === 'village') {
      j.push(this.spawnVillage().then((L) => L));
    } else if (z.blds) {
      j.push(populateRooms(this, z, z.blds));
    }
    // the open world: hostages held at the depot and at the desert positions too
    if (this.sandbox && !z.blds) {
      z.rooms = null; const C = S.camp, R = S.radar, X = PLACES.depot.x, Zd = PLACES.depot.z;
      const H = { cp: [-11, -305, 0, 2, 0.4], camp: [C.x + 6, C.z - 12, PLACES.camp.h, 3, -0.1], depot: [X + 1, Zd - 14.5, 0, 3, 0], radar: [R.x - 2.5, R.z - 8.5, PLACES.radar.h, 2, 0.3] }[z.id];
      if (H) { const [hx, hz, hy0, n, f] = H, hy = this.G.physics.groundAt(hx, hz, hy0 + 2); j.push(captiveGroup(this, z, hx, hz, hy, n, f)); }
    }
    const out = (await Promise.all(j)).flat();
    for (const a of out) a.zone = z;
    z.list = out; z.state = 'live';
    this.G.warmShaders?.();   // the newcomers' materials ready on the GPU before they come into view (no hitch then)
  }
  // a long game stays light: the dead are taken away after a while (out of your sight), a position you left far behind
  // empties until you come back, patrols that wandered far off go. Without this, after a quarter of an hour the
  // world carries every body and every gunman you ever passed, and the game slows down
  reap() {
    const G = this.G, cam = G.camera.position, P = G.player.pos, A = G.ops?.active || this.ops?.active;
    for (const z of this.zones) if (z.state === 'live' && (!A || A.z !== z) && Math.hypot(z.x - P.x, z.z - P.z) > z.act + 320) { this.unpopulate(z); z.briefed = false; }
    const team = new Set(this.team), far = (h) => Math.hypot(h.pos.x - cam.x, h.pos.z - cam.z);
    const kill = (h) => { const i = G.actors.indexOf(h); if (i >= 0) G.actors.splice(i, 1); const a = h.agent || G.agents.find((x) => x.h === h); if (a) { const k = G.agents.indexOf(a); if (k >= 0) G.agents.splice(k, 1); const e = this.enemies.indexOf(a); if (e >= 0) this.enemies.splice(e, 1); } h.dispose(); };
    const dead = G.actors.filter((h) => h.dead && h !== G.tpBody && h.diedAt != null).sort((a, b) => a.diedAt - b.diedAt);
    let n = dead.length;
    for (const h of dead) {
      const age = G.time - h.diedAt, d = far(h), seen = h.inView && d < 120;
      if ((age > 150 && !seen) || (age > 40 && d > 260) || (n > 18 && age > 8 && (!seen || d > 40))) { kill(h); n--; }
    }
    for (const a of this.roamers || []) if (!a.dead && Math.hypot(a.pos.x - P.x, a.pos.z - P.z) > 750) { a.h.dead = true; kill(a.h); }
    if (this.roamers) this.roamers = this.roamers.filter((a) => !a.dead);
  }
  // an operation called off (you went far away): the people of a hostage position go until next time
  unpopulate(z) {
    const G = this.G, gone = new Set([...(z.list || []), ...(z.rooms || []).flatMap((r) => r.hostages.map((h) => h.agent))]);
    for (const a of gone) { if (!a) continue; a.h.dispose(); const i = G.actors.indexOf(a.h); if (i >= 0) G.actors.splice(i, 1); const k = G.agents.indexOf(a); if (k >= 0) G.agents.splice(k, 1); const e = this.enemies.indexOf(a); if (e >= 0) this.enemies.splice(e, 1); }
    z.list = []; z.rooms = null; z.state = 'idle';
  }
  pickNext(first) {
    const P = this.G.player.pos, open = this.zones.filter((z) => z.state !== 'clear');
    this.cur = open.reduce((b, z) => (!b || Math.hypot(z.x - P.x, z.z - P.z) < Math.hypot(b.x - P.x, b.z - P.z) ? z : b), null);
    this._lastTxt = null;
  }
  // the driver stops short of an enemy position (you go in on foot)
  driveStop(o) { const z = this.cur; return z && Math.hypot(o.x - z.x, o.z - z.z) < 5 ? z.r + 110 : 25; }
  tick(dt) {
    const G = this.G, P = G.player;
    if (this.done) return;
    // populate positions as you approach
    for (const z of this.zones) if (z.state === 'idle' && !z.lazy && Math.hypot(z.x - P.pos.x, z.z - P.pos.z) < z.act) this.populate(z);
    // walking into another position makes it the objective
    for (const z of this.zones) if (z !== this.cur && z.state === 'live' && Math.hypot(z.x - P.pos.x, z.z - P.pos.z) < z.r + 70 && !(this.cur?.state === 'live' && Math.hypot(this.cur.x - P.pos.x, this.cur.z - P.pos.z) < this.cur.r + 70)) { this.cur = z; this._lastTxt = null; }
    // a squad at the base: walk up to one of them
    let rp = false; if (!P.vehicle && !P.dead) for (const g of this.reserves || []) { if (g.joined) continue; const a = g.list.find((m) => !m.dead && m.pos.distanceTo(P.pos) < 3.2); if (a) { rp = true; this._rp = true; G.hud.prompt(`<b>F</b> צרף את חוליית ${g.name} (${a.M.short} ועוד ${g.list.filter((m) => !m.dead).length - 1})`); if (G.input.hit('KeyF')) { G.input.pressed.delete('KeyF'); this.recruit(g, 'walk'); } break; } }
    if (!rp && this._rp) { this._rp = false; if (!G.hud.owner) G.hud.prompt(''); }   // walked away: the prompt goes too
    // cleared?
    for (const z of this.zones) if (z.state === 'live' && z.list.length && z.list.every((a) => a.dead)) this.onCleared(z);
    if (this.sandbox) {
      // positions fill up again a few minutes after you leave them; patrols wander in
      this.ops?.update(dt); this.updateAttack(dt);
      for (const z of this.zones) if (z.state === 'clear' && G.time - z.clearT > 180 && Math.hypot(z.x - P.pos.x, z.z - P.pos.z) > z.act + 50) { this.unpopulate(z); z.briefed = false; }
      if ((this.reapT = (this.reapT || 0) - dt) < 0) { this.reapT = 3; this.reap(); }
      this.roamers = this.roamers.filter((a) => !a.dead);
      if ((this.roamT -= dt) < 0) { this.roamT = 75; if (this.roamers.length < 6 && !this.roamBusy) { this.roamBusy = true; this.spawnRoamers().finally(() => { this.roamBusy = false; }); } }
      if (Math.abs(P.pos.x) < 150 && P.pos.z > -130 && P.pos.z < 135 && G.time - (this.supT || -99) > 30 && !P.vehicle) { const low = P.inv.some((id) => P.ammo[id] && P.ammo[id].res < WEAPONS[id].reserve * 0.6) || P.grenades < 3; if (low) { this.supT = G.time; this.resupply(); G.hud.toast('תחמושת', 'התחמשת מחדש בבסיס', 1.8); } }
      return;
    }
    // resupply at the base
    if (Math.abs(P.pos.x) < 150 && P.pos.z > -130 && P.pos.z < 135 && G.time - (this.supT || -99) > 30 && !P.vehicle) { const low = P.inv.some((id) => P.ammo[id] && P.ammo[id].res < WEAPONS[id].reserve * 0.6) || P.grenades < 3; if (low) { this.supT = G.time; this.resupply(); G.hud.toast('תחמושת', 'התחמשת מחדש בבסיס', 1.8); } }
    // the objective text (only when it changes)
    if ((this.tObj -= dt) > 0) return; this.tObj = 0.4;
    const z = this.cur; if (!z) return;
    // the briefing for each target, once, on the radio (what is there, how to take it)
    if (this._hintZ !== z && this.t > 3) { this._hintZ = z; this.say(HQ, `${z.name}: ${z.hint}`); }
    const d = Math.hypot(z.x - P.pos.x, z.z - P.pos.z), k = this.cleared + 1, N = this.zones.length;
    let txt, tgt, quiet = false;
    if (z.state === 'live' && d < z.r + 60) {
      const alive = z.list.filter((a) => !a.dead).length;
      txt = `[${k}/${N}] ${z.name}: נותרו ${alive} חמושים`; tgt = z.list; quiet = this._lastZone === z.id;
    } else {
      txt = `[${k}/${N}] סע אל ${z.name}`; tgt = [{ pos: new THREE.Vector3(z.x, 0, z.z) }];
    }
    if (txt !== this._lastTxt) { this._lastTxt = txt; this.setObj(txt, tgt, { quiet }); this._lastZone = z.state === 'live' && d < z.r + 60 ? z.id : null; }
  }
  resupply() { const P = this.G.player; for (const id of P.inv) if (P.ammo[id]) P.ammo[id].res = WEAPONS[id].reserve; P.grenades = 3; this.G.audio.mech('magIn'); }
  onCleared(z) {
    const G = this.G; z.state = 'clear'; z.clearT = G.time; this.cleared++;
    if (this.sandbox) { this.resupply(); if (!G.quiet) { G.hud.toast(`✓ ${z.name} נוקה`, 'תחמושת מולאה · העמדה תתמלא שוב בעוד כמה דקות', 3); G.audio.ui('objective'); } return; }
    G.stats.kills = G.stats.kills || 0; this.resupply();
    G.hud.toast(`✓ ${z.name} נוקה`, `${this.cleared}/${this.zones.length} עמדות · תחמושת ורימונים מולאו`, 3.5); G.audio.ui('objective');
    const a = this.team.find((t) => !t.dead); if (a) this.say(a.who, ['נקי! העמדה שלנו.', 'שטח נקי. יפה מאוד.', 'זהו, אין יותר תנועה. נקי.'][Math.floor(Math.random() * 3)], { local: a.pos.distanceTo(G.player.pos) < 30 });
    if (this.cleared >= this.zones.length) { this.later(3, () => this.say(HQ, 'עקרב, כאן נשר. כל שטח הפעולה נקי. עבודה מצוינת. חוזרים הביתה.')); this.later(6, () => this.win('כל שש העמדות נוקו.')); return; }
    if (z === this.cur) this.pickNext();
  }
  // down: back at the base after a few seconds, positions you cleared stay clear
  onPlayerDown() {
    const G = this.G; G.hud.toast('נפגעת', 'מפונה לבסיס — חוזר לפעולה בעוד 5 שניות', 4.5);
    this.later(5, () => {
      const P = G.player, s = G.world.spots.spawnBase; G.vehicles.forceOut(true);
      const inv = P.inv.slice(); P.spawn(s.x, s.z, s.yaw, { primary: inv[0], third: inv.length > 2 ? inv[1] : null, secondary: inv[inv.length - 1] });
      for (const a of this.team) if (!a.dead) { const p = [s.x + (Math.random() - 0.5) * 6, s.z + 3 + Math.random() * 3]; a.h.setPos(p[0], p[1], 0); a.stop(); a.order = 'follow'; a.settled = null; }
      G.vm.equip(P.cur); G.hud.resetAway(); G.hud.prompt(''); this.say(HQ, 'עקרב 6, חזרת לבסיס. תתארגן וצא שוב.');
    });
    return true;
  }
  // a fallen teammate is replaced from the base after a minute
  onTeamDeath(a) {
    this.say(HQ, `${a.M.short} נפגע. מחליף יגיע מהבסיס בעוד דקה.`, { pri: true });
    for (const t of this.team) if (!t.dead && t !== a) { t.bark('hurt', {}, { force: true }); break; }
    this.later(60, async () => {
      if (this.done) return; const s = this.G.world.spots.spawnBase, i = this.team.indexOf(a);
      const [n] = await this.spawnTeam([a.M], [[s.x + 2, s.z + 4]]); n.slot = a.slot; n.order = 'follow';
      this.team.splice(this.team.indexOf(a), 1); if (i >= 0) { this.team.splice(this.team.indexOf(n), 1); this.team.splice(i, 0, n); }
      this.say(n.who, 'הגעתי מהבסיס. איפה אתם?');
    });
  }
}

export const MISSION_CLASSES = { hawk: HawkEye, dawn: Breach, depot: Depot, base: BaseRoam, open: OpenWorld, sandbox: OpenWorld };
