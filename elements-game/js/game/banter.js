// Mira and Naor talking to each other while they travel with the hero: a short exchange now and then, spoken aloud
// (English voices, Hebrew subtitles), never during a conversation, a scene or a fight.
// who: 'M' = Mira, 'N' = Naor, 'H' = the hero
export const BANTER = [
  [['N', 'Mira, how much longer? My feet are writing angry letters to my head.', 'מירה, עוד כמה זמן? הרגליים שלי כותבות מכתבי תלונה לראש שלי.'],
   ['M', 'We left an hour ago, Naor.', 'יצאנו לפני שעה, נאור.'],
   ['N', 'A very long hour.', 'שעה ארוכה מאוד.']],
  [['M', 'Arin, do you ever miss the Sanctum?', 'ארין, אתה מתגעגע לפעמים למקדש?'],
   ['H', 'Every day. But I think the monks would want me out here.', 'כל יום. אבל אני חושב שהנזירים היו רוצים שאהיה כאן.'],
   ['M', 'Then we will make them proud. Together.', 'אז נגרום להם להיות גאים. ביחד.']],
  [['N', 'Fun fact: I have never lost a fight with a fish.', 'עובדה מעניינת: אף פעם לא הפסדתי בקרב מול דג.'],
   ['M', 'Because you have never caught one.', 'כי אף פעם לא תפסת אחד.'],
   ['N', 'Undefeated is undefeated, sister.', 'בלתי מנוצח זה בלתי מנוצח, אחותי.']],
  [['M', 'Listen. The wind changed.', 'תקשיבו. הרוח השתנתה.'],
   ['H', 'It is coming from the mountains. Something is moving up there.', 'היא באה מההרים. משהו זז שם למעלה.'],
   ['N', 'Something friendly, I hope. With snacks.', 'משהו ידידותי, אני מקווה. עם חטיפים.']],
  [['N', 'I am adding this road to my map. I will call it… the Road of Naor.', 'אני מוסיף את הדרך הזאת למפה שלי. אני אקרא לה… דרך נאור.'],
   ['M', 'You named the last three roads after yourself.', 'קראת על שמך לשלוש הדרכים הקודמות.'],
   ['N', 'And they were all excellent roads.', 'וכולן היו דרכים מצוינות.']],
  [['M', 'When I was little, Gran told me the water remembers everyone who touched it.', 'כשהייתי קטנה, סבתא סיפרה לי שהמים זוכרים כל מי שנגע בהם.'],
   ['H', 'Then it remembers the old masters too.', 'אז הם זוכרים גם את המאסטרים הקדומים.'],
   ['M', 'And one day, it will remember you.', 'ויום אחד, הם יזכרו גם אותך.']],
  [['N', 'Arin, can you make the wind carry me? Just a little? Like a leaf?', 'ארין, אתה יכול לגרום לרוח לשאת אותי? רק קצת? כמו עלה?'],
   ['H', 'Last time you screamed the whole way down.', 'בפעם הקודמת צרחת כל הדרך למטה.'],
   ['N', 'Those were screams of joy! Mostly.', 'אלה היו צעקות שמחה! בעיקר.']],
  [['M', 'Stay close, both of you. These lands are not safe anymore.', 'תישארו קרובים, שניכם. האדמות האלה כבר לא בטוחות.'],
   ['N', 'Relax. We have a Master of the Four Elements and a boy with a very good sling.', 'תירגעי. יש לנו מאסטר ארבעת היסודות וילד עם קלע טוב מאוד.'],
   ['M', 'That is exactly what worries me.', 'זה בדיוק מה שמדאיג אותי.']],
  [['H', 'Do you think we can really bring the balance back?', 'אתם חושבים שאנחנו באמת יכולים להחזיר את האיזון?'],
   ['M', 'I think you already started.', 'אני חושבת שכבר התחלת.'],
   ['N', 'And I think we need lunch first. Balance is easier on a full stomach.', 'ואני חושב שקודם צריך ארוחת צהריים. איזון קל יותר עם בטן מלאה.']],
  [['N', 'The Bison is looking at me again.', 'הביזון שוב מסתכל עליי.'],
   ['M', 'He likes you.', 'הוא אוהב אותך.'],
   ['N', 'He likes my food. There is a difference.', 'הוא אוהב את האוכל שלי. יש הבדל.']],
];
// called every few seconds by the game while exploring
export function banter(g, dt) {
  const M = g.companion, N = g.companion2;
  if (!M?.inParty || !N?.inParty || M === N || g.dialogue.active || g.cinema?.active || g._banterOn) return;
  g._banterT = (g._banterT ?? 70) - dt; if (g._banterT > 0) return;
  const p = g.player.pos; if (M.pos.distanceTo(p) > 12 || N.pos.distanceTo(p) > 12 || (g.combat?.inCombat ?? false)) { g._banterT = 15; return; }
  g._banterT = 110 + Math.random() * 80;
  const order = (g._banterOrder ||= BANTER.map((_, i) => i).sort(() => Math.random() - 0.5));
  const set = BANTER[order[(g._banterI = ((g._banterI ?? -1) + 1) % order.length)]];
  g._banterOn = true;
  (async () => {
    for (const [w, en, he] of set) {
      if (g.dialogue.active || g.cinema?.active) break;
      const who = w === 'M' ? M : w === 'N' ? N : g.player;
      g.hud?.subtitle(w === 'H' ? g.state.hero.name : who.nameEn || who.name || '', en, he, 3 + en.split(' ').length * 0.32);
      await g.voice.speak(who, en, { he, interrupt: false });
      await new Promise((r) => setTimeout(r, 450));
    }
    g._banterOn = false;
  })();
}
