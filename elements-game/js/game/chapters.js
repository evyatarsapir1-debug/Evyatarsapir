// The saga's chapters: the whole story's structure (twelve chapters across the kingdoms of the wide world), which one you are in, which are done, and the
// title card that opens each. Progress lives in game.state.chapter, so it is saved with everything else.
// Chapters marked ready are playable; the rest are written (summary, teacher, main beats) and open in later updates.
export const CHAPTERS = [
  { id: 'ch1', label: 'פרק 1', labelEn: 'Chapter 1', title: 'ההתעוררות', en: 'The Awakening', ready: true,
    era: 'לפני מאה שנה — והיום', place: 'מקדש וינדמיר · אגם מירומיר · מפרץ קורן',
    summary: 'אָרִין, כשף אוויר צעיר, חי חיים שלווים במקדש וינדמיר, הגבוה בשמיים, עם הנזירים, עם המורה שלו הזקנה ספה ועם הביזון שלו, קֶלוֹ. בלילה אחד כל המאסטרים מתכנסים ומגלים לו שהוא מאסטר ארבעת היסודות, ושמחר לוקחים אותו רחוק. באותו לילה הוא בורח עם הביזון. סערה מעל הים הגדול מורידה אותם אל הגלים, הם טובעים, ובמעמקים מצב האווטאר מתעורר והקרח שומר עליהם. מאה שנה אחר כך, שני אחים משבט המים הדרומי, מירה ונאור, מוצאים את הקרחון בים ליד החוף המושלג של מפרץ קורן.',
    quests: ['p_morning', 'p_chimes', 'p_flight', 'p_seal', 'p_night', 'n_awake', 'n_village', 'n_journey'], side: ['p_melons', 's_crates'] },
  { id: 'ch2', label: 'פרק 2', labelEn: 'Chapter 2', title: 'מאה שנות שתיקה', en: 'A Hundred Years of Silence', ready: true,
    era: 'היום', place: 'לומנריץ׳ ורמת האוויר',
    summary: 'ארין, מירה ונאור טסים על הביזון דרומה, אל עמק לומנריץ׳. השומר איבו מספר להם מה קרה לעולם. סיור של צבא אומת האש מגיע לכפר, ואז ארין חוזר אל הריסות המקדש — לראות במו עיניו.',
    quests: ['c1_world', 'c1_patrol', 'c1_ruins'], side: ['c1_maps', 'mira_herbs', 'bram_trial', 's_crates', 'e_letter'] },
  { id: 'ch3', label: 'פרק 3', labelEn: 'Chapter 3', title: 'החכם שבעננים', en: 'The Sage in the Clouds', ready: true, place: 'פסגת הנץ · מנזר הענן',
    summary: 'פעמון הרוח של ספה מצלצל לבד ומצביע על פסגת הנץ. שם, על מדף סלע מעל העננים, חי החכם אֵלוּן, שלימד את המאסטרים שלפני ארין. הכוח הגדול שבתוך ארין, מצב האווטאר, עדיין ישן, ואסור לגעת בו לפני שלומדים. שיעור אחרי שיעור: נשימה, הפסגה בסערה, הצל של הפחד, והאור הראשון. ואז צבא אומת האש מגיע אל ההר, מכל הכיוונים.',
    quests: ['c3_call', 'c3_l1', 'c3_l2', 'c3_l3', 'c3_l4', 'c3_stand'],
    beats: ['פעמון הרוח מצביע על פסגת הנץ', 'החכם אֵלוּן ומנזר הענן', 'ארבעה שיעורים, לאט לאט', 'כולם נגדך: מצב האווטאר והר מהאדמה'] },
  { id: 'ch4', label: 'פרק 4', labelEn: 'Chapter 4', title: 'איסקרה', en: 'Iskarra', ready: true, quests: ['c4_north', 'c4_chief', 'c4_l1', 'c4_l2', 'c4_spy', 'c4_harbor'], element: 'water', teacher: 'המורה נאלה גלקורן, אמנית המים', place: 'איסקרה, בירת שבט המים הצפוני',
    summary: 'העיר הענקית של שבט המים: תעלות, גשרי קרח וארמון על הים. ארין לומד מים: זרם, שוט, ריפוי וקרח. ואז מגיע צי הברזל של האדמירל קיידרין, והנמל של איסקרה הופך לשדה קרב.',
    beats: ['לזכות באמון הצ׳יף של איסקרה', 'אימוני מים בתעלות', 'הנסיך קאלן מגיע בסתר', 'קרב הנמל מול צי הברזל'] },
  { id: 'ch5', label: 'פרק 5', labelEn: 'Chapter 5', title: 'נהר הטורם', en: 'The Torrem River', ready: true, quests: ['c5_south', 'c5_raid', 'c5_dew', 'c5_kaelan', 'c5_lake'], place: 'כפר אלונים · אבן־טל · כפר הטחנות · אגם ויל',
    summary: 'מסע דרומה לאורך הנהר הגדול, דרך כפרי ממלכת האדמה. הנסיך קאלן רודף אחריהם בכל צעד. בכפרים הם רואים מה המלחמה עושה לאנשים, ומחליטים לא רק לברוח, אלא לעזור.',
    beats: ['להגן על כפר אלונים מפשיטה', 'טליה ומחנה הכלובים באבן־טל', 'קרב ראשון מול הנסיך קאלן', 'השיט באגם ויל'] },
  { id: 'ch6', label: 'פרק 6', labelEn: 'Chapter 6', title: 'בר־טורם', en: 'Bar Torrem', ready: true, quests: ['c6_gate', 'c6_traitor'], element: 'earth', teacher: 'בורגה, לוחם האבן', place: 'בר־טורם, בירת ממלכת האדמה',
    summary: 'בירת האדמה העצומה, מוקפת חומות כפולות. בתוך העיר כולם מעמידים פנים שאין מלחמה. ארין לומד אדמה: סלע, חומה, שריון ותחושת אדמה. הוא מגלה שבעיר העליונה מישהו כבר עובד בשביל שליט האש.',
    beats: ['להיכנס לעיר דרך השער הגדול', 'השוק, השכונות והמשטרה החשאית', 'אימוני אדמה עם בורגה', 'לחשוף את הבוגד בארמון'] },
  { id: 'ch7', label: 'פרק 7', labelEn: 'Chapter 7', title: 'מדבר הזעפרן', en: 'The Saffron Waste', ready: true, quests: ['c7_sand'], place: 'מדבר הזעפרן · נווה הזעפרן',
    summary: 'סופת חול מפרידה בין החברים. בנווה ובחורבות הספרייה הקבורה בחול, ארין מגלה את הסוד: שליט האש בונה את "מנוע הליקוי", שיכבה את כל היסודות חוץ מאש.',
    beats: ['לשרוד את סופת החול', 'למצוא את החברים', 'הספרייה הקבורה', 'סוד מנוע הליקוי'] },
  { id: 'ch8', label: 'פרק 8', labelEn: 'Chapter 8', title: 'המצור על גרייבלמור', en: 'The Siege of Gravelmoor', ready: true, quests: ['c8_siege'], place: 'גרייבלמור',
    summary: 'צבא האש של המרשלית איזולדה וארן צר על גרייבלמור. הקרב הגדול הראשון: חומות, מכונות מצור ולוחמי אש, וארין צריך לבחור בין להציל את העיר לבין לרדוף אחרי וארן.',
    beats: ['להגיע לפני שהחומה נופלת', 'להגן על השערים', 'דו־קרב מול המרשלית וארן', 'המחיר של הניצחון'] },
  { id: 'ch9', label: 'פרק 9', labelEn: 'Chapter 9', title: 'איי האש', en: 'The Fire Isles', ready: true, quests: ['c9_isles', 'c9_fort'], element: 'fire', teacher: 'סֵרָה, פועלת המזח, ומורה מורד מבני האש', place: 'חוף מזרחי · נמל האפר · הר הזעם',
    summary: 'בסתר, על ספינת סוחר, אל ארץ האויב. ארין לומד אש מהמורדים: נשימה, כדור, גל וברק. בני האש אינם רק חיילים, יש ביניהם גם אנשים שחולמים על שלום.',
    beats: ['להסתנן לנמל האפר', 'אימוני אש עם המורדים', 'לטפס על הר הזעם', 'מבצר הלהבה השחורה'] },
  { id: 'ch10', label: 'פרק 10', labelEn: 'Chapter 10', title: 'פירוס', en: 'Pyrrhos', ready: true, quests: ['c10_pyrrhos'], place: 'פירוס, בירת אומת האש',
    summary: 'ארמון שליט האש על הטרסות מתחת להר הזעם. ארין פוגש סוף סוף את הריבון אזקר וורת׳ ומבין מה מניע אותו: פעם הוא איבד הכול בשריפה שאיש לא עצר, ומאז הוא מאמין שרק אש אחת, שלו, תביא סדר לעולם. בקרב על המנוע ארין נפגע ומצב האווטאר נעלם.',
    beats: ['להיכנס לבירה', 'פגישה עם הריבון', 'הקרב על מנוע הליקוי', 'השבר: מצב האווטאר נעלם'] },
  { id: 'ch11', label: 'פרק 11', labelEn: 'Chapter 11', title: 'האור שבפנים', en: 'The Light Within', ready: true, quests: ['c11_allies'],
    summary: 'ארין מתחזק בדרך אחרת: משלב את ארבעת היסודות בלי מצב האווטאר. החברים עוברים בכל הממלכות ומגייסים בעלי ברית: איסקרה, בר־טורם, הכפרים ומורדי האש.',
    beats: ['שילובי יסודות חדשים', 'לגייס את איסקרה', 'לגייס את בר־טורם', 'לאחד את מורדי האש'] },
  { id: 'ch12', label: 'פרק 12', labelEn: 'Chapter 12', title: 'השמיים הבוערים', en: 'The Burning Sky', ready: true, quests: ['c12_sky'],
    summary: 'המלחמה הגדולה מעל הים המזרחי. מירה מובילה את צי שבט המים, נאור מחבל במנוע, הביזון נושא את בעלי הברית. בצריח של פירוס ארין נלחם בריבון אזקר וורת׳, ומצב האווטאר מתעורר מחדש.',
    beats: ['המערכה על הים והשמיים', 'כל חבר בתפקידו', 'הדו־קרב בצריח', 'ההתעוררות', 'השלב האחרון: ארבעת היסודות'] },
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
  async titleCard(c, i) { const C = CHAPTERS[i]; await c.card(C.label, C.title, '', 4.2); }
}
