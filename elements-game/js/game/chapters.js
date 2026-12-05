// The saga's chapters: the whole story's structure (eight chapters), which one you are in, which are done, and the
// title card that opens each. Progress lives in game.state.chapter, so it is saved with everything else.
// Chapters marked ready are playable; the rest are written (summary, teacher, main beats) and open in later updates.
export const CHAPTERS = [
  { id: 'ch1', label: 'פרק 1', labelEn: 'Chapter 1', title: 'ההתעוררות', en: 'The Awakening', ready: true,
    era: 'לפני מאה שנה — והיום', place: 'מקדש וינדמיר · אגם מירומיר · מפרץ קורן',
    summary: 'אָרִין, מאג אוויר צעיר, חי חיים שלווים במקדש וינדמיר, הגבוה בשמיים, עם הנזירים, עם המורה שלו הזקנה ספה ועם הביזון שלו, קֶלוֹ. בלילה אחד כל המאסטרים מתכנסים ומגלים לו שהוא מאסטר ארבעת היסודות, ושמחר לוקחים אותו רחוק. באותו לילה הוא בורח עם קלו. סערה מעל הים הגדול מורידה אותם אל הגלים, הם טובעים, ובמעמקים מצב האווטאר מתעורר והקרח שומר עליהם. מאה שנה אחר כך, שני אחים משבט הגאות הדרומי, מירה ונאור, מוצאים את הקרחון בים ליד החוף המושלג של מפרץ קורן.',
    quests: ['p_morning', 'p_chimes', 'p_flight', 'p_seal', 'p_night', 'n_awake', 'n_village', 'n_journey'], side: ['p_melons', 's_crates'] },
  { id: 'ch2', label: 'פרק 2', labelEn: 'Chapter 2', title: 'מאה שנות שתיקה', en: 'A Hundred Years of Silence', ready: true,
    era: 'היום', place: 'לומנריץ׳ ורמת הרוחות',
    summary: 'ארין, מירה ונאור טסים על קלו דרומה, אל עמק לומנריץ׳. השומר איבו מספר להם מה קרה לעולם. סיור של צבא האפר מגיע לכפר, ואז ארין חוזר אל הריסות המקדש — לראות במו עיניו.',
    quests: ['c1_world', 'c1_patrol', 'c1_ruins'], side: ['c1_maps', 'mira_herbs', 'bram_trial', 's_crates', 'e_letter'] },
  { id: 'ch3', label: 'פרק 3', labelEn: 'Chapter 3', title: 'שבטי הגאות', en: 'The Tide-Clans', ready: false, element: 'water', teacher: 'המורה נאלה גלקורן, אמנית המים של אילווריס',
    summary: 'חזרה לצפון. ארין לומד מים מהמורה נאלה: אימוני גלים, שוט מים, ריפוי וקרח. משימות צד בכפרי הדייגים, ציד ספינות־אפר, רגעים מצחיקים עם נאור על הקרח, וקרב גדול על הנמל של מפרץ קורן.',
    beats: ['לזכות באמון שבט הגאות', 'אימוני מים בהדרגה: זרם, שוט, מגן, ריפוי, קרח', 'להציל את ספינות הדייגים מצי האפר', 'קרב הנמל — להשתמש בכל מה שנלמד'] },
  { id: 'ch4', label: 'פרק 4', labelEn: 'Chapter 4', title: 'כתר האבן', en: 'The Stone Crown', ready: false, element: 'earth', teacher: 'בורגה, לוחם האבן העיקש מוארו־דון',
    summary: 'וארו־דון, עיר האבן שמניפה את דגלי הכס. ארין לומד להזיז סלעים, להרים חומות ועמודים, לשריין את עצמו באבן ולהרגיש את האדמה. מרד במחצבה, מבוך מנהרות ולורד שנאלץ לבחור צד.',
    beats: ['להיכנס לעיר האבן', 'למצוא את המורה שמסרב ללמד', 'אימוני אדמה: סלע, חומה, עמוד, שריון, תחושת אדמה', 'לשחרר את פועלי המחצבה', 'להוריד את דגלי הכס מהשער'] },
  { id: 'ch5', label: 'פרק 5', labelEn: 'Chapter 5', title: 'לב הגחלת', en: 'The Ember Heart', ready: false, element: 'fire', teacher: 'מורה מורד/ת מבני האש — וסֵרָה, פועלת המזח',
    summary: 'מצודת הגחלת והר האפר. ארין לומד שאש היא נשימה וחיים. הם מגלים את סוד כס הגחלת: הכס שואב את המעיינות — "ההשתקה" — ומתכנן את מנוע הליקוי.',
    beats: ['לחצות אל מצודת הגחלת בסתר', 'אימוני אש: נשימה, כדור, גל, ברק', 'לטפס להר האפר', 'לגלות את סוד ההשתקה', 'לברוח מהמצודה'] },
  { id: 'ch6', label: 'פרק 6', labelEn: 'Chapter 6', title: 'השבר', en: 'The Shattering', ready: false,
    summary: 'בקרב על מנוע הליקוי ארין נכנס למצב האווטאר — ונפגע מחנית "אש־האין". הוא שורד, אבל מצב האווטאר נעלם. משימות בלי הכוח הגדול: להסתתר, להתאושש, לסמוך על החברים.',
    beats: ['המתקפה על מנוע הליקוי', 'מצב האווטאר — והפגיעה', 'בריחה עם חבר פצוע', 'הימים השקטים: ארין בלי מצב האווטאר'] },
  { id: 'ch7', label: 'פרק 7', labelEn: 'Chapter 7', title: 'האור שבפנים', en: 'The Light Within', ready: false,
    summary: 'ארין מתחזק בדרך אחרת: משלב את ארבעת היסודות בלי מצב האווטאר. החברים מגייסים בעלי ברית — שבטי הגאות, עיר האבן ומורדי האש. הכנות למלחמה.',
    beats: ['שילובי יסודות חדשים', 'לגייס את שבטי הגאות', 'לגייס את וארו־דון', 'לאחד את מורדי האש'] },
  { id: 'ch8', label: 'פרק 8', labelEn: 'Chapter 8', title: 'השמיים הבוערים', en: 'The Burning Sky', ready: false,
    summary: 'המלחמה הגדולה. מירה מובילה את שבטי הגאות, נאור מחבל במנוע, קלו נושא את בעלי הברית. בצריח הגחלת ארין נלחם בריבון אזקר וורת׳ — ומצב האווטאר מתעורר מחדש. השלב האחרון: כל ארבעת היסודות.',
    beats: ['המערכה על השמיים', 'כל חבר בתפקידו', 'הדו־קרב בצריח הגחלת', 'ההתעוררות', 'השלב האחרון — ארבעת היסודות'] },
];

export class Chapters {
  constructor(game) { this.game = game; this.list = CHAPTERS; }
  get S() { return this.game.state.chapter; }
  get on() { return !!this.game.state.chapter; }   // saves from before the saga do not use chapters
  get cur() { return this.S ? CHAPTERS[this.S.cur] : null; }
  get index() { return this.S ? this.S.cur : -1; }
  isDone(i) { return !!this.S?.done?.includes(i); }
  start() { this.game.state.chapter = { cur: 0, done: [] }; }
  set(i) { const S = this.S; S.cur = i; this.game.quests?.journal(`${CHAPTERS[i].label}: ${CHAPTERS[i].title}`); this.game.save?.auto(); }
  complete(i) { const S = this.S; if (!S.done.includes(i)) S.done.push(i); this.game.save?.auto(); }
  // the chapter's opening card
  async titleCard(c, i) { const C = CHAPTERS[i]; await c.card(C.label + ' · ' + C.labelEn, C.title, C.en, 4.2); }
}
