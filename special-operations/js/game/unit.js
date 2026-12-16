// The unit: team "Scorpion" (עקרב) of Unit 7 - names, call signs, roles, faces, personalities and how each one talks.
export const TEAM = [
  { id: 'avi', name: 'רס"ל אבי שושן', call: 'עקרב 1', short: 'אבי', role: 'מפקד הצוות', head: 'Male_Adult_05', voice: 0, pitch: 0.85, rate: 1.0,
    bio: 'בן 34, 12 שנים ביחידה. שקט, מדויק, לא מרים את הקול גם כשהכול בוער. אב לשלושה, מבשל לכל הצוות בשישי.',
    lines: { contact: ['מגע, {dir}!', 'יש לי מחבל {dir}, {dist} מטר.'], kill: ['נוטרל.', 'מטרה למטה.'], reload: ['מחליף מחסנית.'], clear: ['נקי. ממשיכים.'], hurt: ['נפגעתי, אני בסדר, ממשיכים!'], move: ['זזים.', 'אחריי.'], ack: ['קיבלתי.', 'מבוצע.'] } },
  { id: 'dana', name: 'סמ"ר עידו "שועל" כץ', call: 'עקרב 2', short: 'שועל', role: 'חוד / פורץ', head: 'Male_Adult_04', voice: 1, pitch: 1.05, rate: 1.15,
    bio: 'בן 26, הכי מהיר בצוות. הומור שחור, תמיד ראשון בדלת. אוסף כובעי בייסבול מכל מקום שהיה בו.',
    lines: { contact: ['תנועה {dir}! מחבל חמוש!', 'רואה אותו! {dir}, {dist}!'], kill: ['תפסתי אותו.', 'הוא גמור.', 'אחד פחות.'], reload: ['מחסנית!', 'מחליף, תחפו עליי!'], clear: ['חדר נקי!', 'נקי!'], hurt: ['אח, זה שורף... אני בסדר!'], move: ['אני זז.', 'יאללה, קדימה.'], ack: ['על זה.', 'בסדר גמור.'] } },
  { id: 'yoni', name: 'סמ"ר יונתן "דוב" אזולאי', call: 'עקרב 3', short: 'דוב', role: 'מקלען', head: 'Male_Adult_08', voice: 2, pitch: 0.75, rate: 0.95,
    bio: 'בן 29, הגדול בצוות. סוחב את המקלע כאילו הוא צעצוע. רגוע, מדבר מעט, ואם הוא אומר משהו - כדאי להקשיב.',
    lines: { contact: ['אויב {dir}.', 'מגע {dir}, יורה.'], kill: ['נפל.', 'מטרה נוטרלה.'], reload: ['מטעין.'], clear: ['נקי.'], hurt: ['פגעו בי. ממשיך.'], move: ['זז.'], ack: ['כן.', 'מבוצע.'] } },
  { id: 'omer', name: 'רב"ט עומר "ינשוף" ברק', call: 'עקרב 4', short: 'ינשוף', role: 'צלף / תצפיתן', head: 'Male_Adult_14', voice: 3, pitch: 1.1, rate: 1.05,
    bio: 'בן 22, הצעיר בצוות. עיניים של נשר וזיכרון של מחשב - יודע את הטווח לכל סלע. לומד הנדסה בהתכתבות.',
    lines: { contact: ['תצפית: מחבל {dir}, טווח {dist}.', 'יש לי עין עליו, {dir}.'], kill: ['פגיעה. נוטרל.', 'טוב מאוד, ירייה נקייה.'], reload: ['מטעין.'], clear: ['שטח נקי מכאן.'], hurt: ['נפגעתי!'], move: ['זז לעמדה.'], ack: ['רשמתי.', 'קיבלתי.'] } },
];
export const HQ = { name: 'חמ"ל', call: 'נשר', hq: true, voice: 4, pitch: 0.95 };
export const PILOT = { name: 'סרן מיכל לוי', call: 'עוף 6', hq: true, voice: 5, pitch: 1.2 };
export const DIRS = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
export function bearing(fx, fz, tx, tz) { const a = Math.atan2(tx - fx, -(tz - fz)); return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]; }
// lines every teammate can say (in addition to their own)
const GENERIC = {
  sector: ['מכסה {dir}.', 'אני על {dir}.', 'גזרה {dir} שלי.', 'מחזיק {dir}, נקי.'],
  clearLine: ['זהירות, אני בקו האש!', 'זז לך מהקו.', 'רגע, אני מולך — זז הצידה.'],
  drive: ['אני נוהג. עלו.', 'תפסתי הגה. עולים!', 'אני לוקח את הרכב, תעלו.'],
  pickup: ['בדרך אליך עם הרכב.', 'מביא את הרכב, חכה שם.'],
  arrive: ['הגענו. יורדים.', 'זהו, מכאן ברגל.', 'עצרתי. כולם החוצה.'],
  go: ['כולם בפנים, זזים.', 'יוצאים לדרך.', 'נוסעים.'],
};
export function line(member, kind, vars = {}) {
  const L = member.lines?.[kind] || GENERIC[kind]; if (!L) return '';
  return L[Math.floor(Math.random() * L.length)].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
// ranks / progression
export const RANKS = [[0, 'טוראי'], [400, 'רב"ט'], [1000, 'סמל'], [2000, 'סמ"ר'], [3500, 'רס"ל'], [5500, 'סגן']];
export function rankOf(xp) { let r = RANKS[0][1]; for (const [x, n] of RANKS) if (xp >= x) r = n; return r; }
