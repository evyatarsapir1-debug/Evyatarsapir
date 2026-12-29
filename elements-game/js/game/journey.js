// The rest of the journey: Chapters Six to Twelve, the end, and the free world after it.
//  6  Bar Torrem        - the Earth capital; Master Borga teaches earth; a traitor in the palace
//  7  The Saffron Waste - a sandstorm, raiders, and the secret of the Eclipse Engine in the buried library
//  8  Gravelmoor        - the siege; General Cassia Varn, granddaughter of the Marshal who burned Windmere
//  9  The Fire Isles    - in secret to Ashport; Sera of the docks teaches fire; the Blackflame Fortress
// 10  Pyrrhos           - the Sovereign Azkar Vorth; the fight for the Engine; the Avatar State is broken
// 11  The Light Within  - the four elements without the Avatar State; the allies gather
// 12  The Burning Sky   - the last battle; the Avatar wakes again; balance - the end, and the credits
// After the end: the world stays open. The Sovereign's last loyal squads still raid villages here and there; every
// village saved brings people to the new city the hero founds where the four kingdoms meet - Concord.
import * as THREE from 'three';
import { OUTER } from '../world/layout.js';
import { Soldier } from '../actors/soldier.js';
import { dress } from '../actors/attire.js';
import { rand, pick } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const ground = (g, p, dy = 0) => p.clone().setY(g.terrain.heightAt(p.x, p.z) + dy);
const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
const ch = (i) => i;   // chapter index (Chapter Six is index 5)

// ---- the people ----
export const BORGA = { id: 'borga', era: 'present', name: 'המורה בורגה', nameEn: 'Master Borga', head: 'Male_Adult_09', body: 'Male_Adult_09', height: 1.86, broaden: 1.14, grey: 0.5,
  attire: ['earth', 'teacher', { acc: ['belt', 'sash', 'headband'], band: 0x3a6a24, shirt: 0x4a6a26, pants: 0x3a2e1c }], voice: { g: 'm', pitch: 0.7, rate: 0.86, idx: 3 } };
export const SERA = { id: 'sera', era: 'present', name: 'סֵרָה', nameEn: 'Sera of the Docks', head: 'Female_Adult_05', body: 'Female_Adult_05', height: 1.68, fair: 0xd4a888,
  attire: ['fire', 'citizen', { acc: ['sash', 'belt', 'tail'], shirt: 0x7a2a1a, pants: 0x2a1e18, hair: 0x14100c }], voice: { g: 'f', pitch: 0.95, rate: 1.0, idx: 1 } };
const SOV = { name: 'הריבון אזקר וורת׳', nameEn: 'Sovereign Azkar Vorth', voice: { g: 'm', pitch: 0.75, rate: 0.9, idx: 0 } };
const CASSIA = { name: 'הגנרלית קסיה וארן', nameEn: 'General Cassia Varn', voice: { g: 'f', pitch: 0.85, rate: 0.95, idx: 1 } };

// ---- places (worked out when the world is there) ----
const gateDir = (g, o) => { const a = g.cities?.gatesOf?.(o)?.[0] ?? Math.PI / 2; return V(Math.cos(a), 0, Math.sin(a)); };
const inCity = (g, o, k, side = 0) => { const d = gateDir(g, o), s = V(-d.z, 0, d.x); return ground(g, V(o.x, 0, o.z).addScaledVector(d, o.r * k).addScaledVector(s, side)); };
const P = {
  capGate: (g) => inCity(g, OUTER.ecap, 1.05),
  capPlaza: (g) => { const o = OUTER.ecap, G0 = g.cities?.gatesOf?.(o)?.[0] ?? Math.PI / 2, R = o.r * 0.92; return ground(g, V(o.x + Math.cos(G0 + 0.55) * R * 0.44 + 8, 0, o.z + Math.sin(G0 + 0.55) * R * 0.44 + 8)); },
  capPalace: (g) => inCity(g, OUTER.ecap, 0.92 * 0.27 + 0.06),
  library: (g) => ground(g, V(OUTER.oasis.x + 140, 0, OUTER.oasis.z + 90)),
  oasis: (g) => ground(g, V(OUTER.oasis.x, 0, OUTER.oasis.z + 30)),
  gravel: (g) => inCity(g, OUTER.etown, 1.25),
  port: (g) => inCity(g, OUTER.fport, 0.45),
  fort: (g) => inCity(g, OUTER.ffort, 1.2),
  pyrGate: (g) => inCity(g, OUTER.fcap, 0.95),
  pyrHeart: (g) => inCity(g, OUTER.fcap, 0.18),
  chief: (g) => g.npcById.chief?.pos?.clone() || ground(g, V(OUTER.ncity.x, 0, OUTER.ncity.z)),
};

// ---- the conversations ----
export const JOURNEY_DIALOGUES = {
  borga_meet: { start: 'a', focus: 'borga', nodes: {
    a: line('borga', 'Another one. Every week some child comes to my door and says he wants to be a hero. Go home.', 'עוד אחד. כל שבוע איזה ילד בא לדלת שלי ואומר שהוא רוצה להיות גיבור. לך הביתה.', 'b'),
    b: line('hero', 'I am not here to be a hero. I am the Avatar, and I have to learn earth before the Sovereign burns everything.', 'אני לא פה כדי להיות גיבור. אני האווטאר, ואני חייב ללמוד אדמה לפני שהריבון ישרוף הכול.', 'c', { face: 'angry' }),
    c: line('borga', 'The Avatar. Hm. Air is the opposite of earth, boy. You run, you dodge, you fly away. Earth does not move. Earth stands.', 'האווטאר. הממ. אוויר הוא ההפך של אדמה, ילד. אתה רץ, מתחמק, עף. אדמה לא זזה. אדמה עומדת.', 'd'),
    d: line('borga', 'Plant your feet. Feel the stone. When it pushes back, you push harder. Show me.', 'תנעץ את הרגליים. תרגיש את האבן. כשהיא דוחפת בחזרה, אתה דוחף חזק יותר. תראה לי.', 'end'),
  } },
  borga_l1: { start: 'a', focus: 'borga', nodes: {
    a: line('borga', 'Not bad. You hit like a rock now, not like a feather. But a master also feels what is coming, through the ground.', 'לא רע. עכשיו אתה מכה כמו סלע, לא כמו נוצה. אבל מאסטר גם מרגיש מה בא, דרך האדמה.', 'b'),
    b: line('borga', 'And through the ground I feel something rotten in this city. Men in the upper ring who answer to the Sovereign. The King does not believe me.', 'ודרך האדמה אני מרגיש משהו רקוב בעיר הזאת. אנשים בטבעת העליונה שעונים לריבון. המלך לא מאמין לי.', 'c', { face: 'concern' }),
    c: line('hero', 'Then we show him. Where are they?', 'אז נראה לו. איפה הם?', 'end'),
  } },
  borga_after: { start: 'a', focus: 'borga', nodes: {
    a: line('borga', 'The King saw it with his own eyes. The traitors are in chains. You did well, Avatar. You stood.', 'המלך ראה את זה במו עיניו. הבוגדים בשלשלאות. עשית טוב, אווטאר. עמדת.', 'b', { face: 'smile' }),
    b: line('borga', 'One of them talked. The Sovereign is building a machine. The plans are in the old library under the Saffron Waste. Go, before the sand takes it.', 'אחד מהם דיבר. הריבון בונה מכונה. התוכניות בספרייה העתיקה מתחת למדבר הזעפרן. לך, לפני שהחול יבלע אותה.', 'end'),
  } },
  sera_meet: { start: 'a', focus: 'sera', nodes: {
    a: line('sera', 'Keep your voice down. If the harbour guards hear the word Avatar, we will all hang from the cranes.', 'תדבר בשקט. אם שומרי הנמל ישמעו את המילה אווטאר, כולנו נתלה על המנופים.', 'b'),
    b: line('hero', 'You are with the rebels? You can bend fire?', 'את מהמורדים? את יודעת לכשף אש?', 'c'),
    c: line('sera', 'Fire is not anger. That is the lie they teach here. Fire is breath. Life. The sun in your chest. Breathe in, and let it out slowly.', 'אש היא לא כעס. זה השקר שמלמדים פה. אש היא נשימה. חיים. השמש שבחזה שלך. תנשום פנימה, ותוציא לאט.', 'd'),
    d: line('sera', 'Show me a small flame first. Not a fireball. A flame that does not hurt anyone.', 'תראה לי קודם להבה קטנה. לא כדור אש. להבה שלא פוגעת באף אחד.', 'end'),
  } },
  sera_l1: { start: 'a', focus: 'sera', nodes: {
    a: line('sera', 'You see? It listens when you are calm. Now you are ready for the hard part.', 'אתה רואה? היא מקשיבה כשאתה רגוע. עכשיו אתה מוכן לחלק הקשה.', 'b', { face: 'smile' }),
    b: line('sera', 'The Blackflame Fortress, on the island to the south. They keep the Engine core there. Break it, and the Sovereign will have to come out himself.', 'מבצר הלהבה השחורה, על האי בדרום. שם הם שומרים את הליבה של המנוע. תשבור אותה, והריבון יצטרך לצאת בעצמו.', 'end'),
  } },
  chief_rally: { start: 'a', focus: 'chief', nodes: {
    a: line('hero', 'Chief, the Sovereign almost won. I need Iskarra. I need your fleet.', 'צ׳יף, הריבון כמעט ניצח. אני צריך את איסקרה. אני צריך את הצי שלכם.', 'b', { face: 'concern' }),
    b: line('chief', 'You saved this city when nobody else could. Our ships sail at dawn. Mira will lead them.', 'הצלת את העיר הזאת כשאף אחד אחר לא יכול היה. הספינות שלנו מפליגות עם שחר. מירה תוביל אותן.', 'end'),
  } },
  borga_rally: { start: 'a', focus: 'borga', nodes: {
    a: line('hero', 'Master Borga. This time I need more than a lesson.', 'המורה בורגה. הפעם אני צריך יותר משיעור.', 'b'),
    b: line('borga', 'Then you will have more than a lesson. Ten thousand earthbenders. And me. I am too old to stay home.', 'אז יהיה לך יותר משיעור. עשרת אלפים כשפי אדמה. ואני. אני זקן מדי בשביל להישאר בבית.', 'end', { face: 'smile' }),
  } },
  sera_rally: { start: 'a', focus: 'sera', nodes: {
    a: line('hero', 'Sera. When the fleets come, the people of Pyrrhos must not think we came to burn them.', 'סרה. כשהציים יגיעו, אסור שאנשי פירוס יחשבו שבאנו לשרוף אותם.', 'b'),
    b: line('sera', 'They will open the gates from the inside. Not everyone in the Fire Nation loves the Sovereign, Arin. Most of us only fear him.', 'הם יפתחו את השערים מבפנים. לא כולם באומת האש אוהבים את הריבון, ארין. רובנו רק מפחדים ממנו.', 'end'),
  } },
};

// ---- the quests ----
const kill = (tag, count, text, at, x = {}) => ({ type: 'kill', tag, count, text, marker: (g) => g.saga.nearestFoe(tag) || at(g), onStart: (g) => g.saga.journey.squad(tag), onLoad: (g) => g.saga.journey.squad(tag), ...x });
const reach = (text, at, r = 40, x = {}) => ({ type: 'reach', r, text, marker: (g) => at(g).setY(at(g).y + 3), ...x });
const talk = (npc, dlg, text, x = {}) => ({ type: 'talk', npc, dlg, text, marker: (g) => g.npcById[npc]?.pos, onStart: (g) => g.saga.journey.place(), onLoad: (g) => g.saga.journey.place(), ...x });
export const JOURNEY_QUESTS = {
  c6_gate: { main: true, chapter: ch(5), title: 'השער הגדול', titleEn: 'The Great Gate', reward: { xp: 120 }, stages: [
    reach('עוף/עופי מערבה אל בר־טורם, בירת האדמה', P.capGate, 60, { journal: 'בבר־טורם חי המורה בורגה. הוא יכול ללמד אותי אדמה.', onDone: (g) => g.saga.scene('capArrive') }),
    talk('borga', 'borga_meet', 'מצא/י את המורה בורגה ברחבת השוק', { onDone: (g) => g.learnFrom('earth') }),
    { type: 'cast', el: 'earth', count: 6, text: 'הפעל/י את כוחות האדמה (6 פעמים)', marker: (g) => g.npcById.borga?.pos, journal: 'אדמה לא זזה. אדמה עומדת.' },
    talk('borga', 'borga_l1', 'דבר/י עם המורה בורגה'),
  ], onComplete: (g) => g.quests.start('c6_traitor') },
  c6_traitor: { main: true, chapter: ch(5), title: 'הבוגדים בטבעת העליונה', titleEn: 'Traitors of the Upper Ring', reward: { xp: 250, items: { draught: 2, coin: 50 } }, stages: [
    kill('agents', 5, 'חשוף/חשפי את סוכני הריבון ליד הארמון', P.capPalace, { journal: 'אנשים בטבעת העליונה עובדים בשביל הריבון.' }),
    talk('borga', 'borga_after', 'חזור/חזרי למורה בורגה'),
  ], onComplete: (g) => g.saga.journey.endChapter(5) },
  c7_sand: { main: true, chapter: ch(6), title: 'סופת החול', titleEn: 'The Sandstorm', reward: { xp: 200 }, stages: [
    reach('עוף/עופי דרומה אל נווה הזעפרן, במדבר', P.oasis, 50, { journal: 'בספרייה הקבורה תחת המדבר יש תוכניות של מכונה.', onDone: (g) => g.saga.scene('sandstorm') }),
    kill('raiders', 5, 'הבס/הביסי את שודדי החול שתוקפים את הנווה', P.oasis),
    reach('מצא/י את הספרייה הקבורה בחול, ממזרח לנווה', P.library, 18, { onDone: (g) => g.saga.scene('library') }),
  ], onComplete: (g) => g.saga.journey.endChapter(6) },
  c8_siege: { main: true, chapter: ch(7), title: 'המצור על גרייבלמור', titleEn: 'The Siege of Gravelmoor', reward: { xp: 350, items: { draught: 3 } }, stages: [
    reach('עוף/עופי לגרייבלמור — העיר בסכנה', P.gravel, 55, { onDone: (g) => g.saga.scene('gravelArrive') }),
    kill('besiegers', 8, 'הגן/הגיני על השער מפני צבא האש', P.gravel),
    kill('cassia', 1, 'הבס/הביסי את הגנרלית קסיה וארן', P.gravel, { onDone: (g) => g.saga.scene('cassiaDown') }),
  ], onComplete: (g) => g.saga.journey.endChapter(7) },
  c9_isles: { main: true, chapter: ch(8), title: 'איי האש', titleEn: 'The Fire Isles', reward: { xp: 300 }, stages: [
    reach('עוף/עופי בסתר מזרחה, מעבר לים, אל נמל האפר', P.port, 45, { onDone: (g) => g.saga.scene('portArrive') }),
    talk('sera', 'sera_meet', 'מצא/י את סרה, פועלת המזח', { onDone: (g) => g.learnFrom('fire') }),
    { type: 'cast', el: 'fire', count: 6, text: 'הפעל/י את כוחות האש — ברוגע (6 פעמים)', marker: (g) => g.npcById.sera?.pos, journal: 'אש היא לא כעס. אש היא נשימה.' },
    talk('sera', 'sera_l1', 'דבר/י עם סרה'),
  ], onComplete: (g) => g.quests.start('c9_fort') },
  c9_fort: { main: true, chapter: ch(8), title: 'מבצר הלהבה השחורה', titleEn: 'The Blackflame Fortress', reward: { xp: 400, items: { draught: 3, coin: 80 } }, stages: [
    reach('עוף/עופי אל מבצר הלהבה השחורה, באי שבדרום', P.fort, 50),
    kill('blackflame', 8, 'פרוץ/פרצי את שומרי המבצר', P.fort),
  ], onComplete: (g) => g.saga.scene('coreBroken').then(() => g.saga.journey.endChapter(8)) },
  c10_pyrrhos: { main: true, chapter: ch(9), title: 'פירוס', titleEn: 'Pyrrhos', reward: { xp: 450 }, stages: [
    reach('היכנס/י לפירוס, בירת אומת האש', P.pyrGate, 50, { onDone: (g) => g.saga.scene('sovereignMeet') }),
    kill('engine', 8, 'הבס/הביסי את שומרי מנוע הליקוי', P.pyrHeart),
  ], onComplete: (g) => g.saga.scene('shatter').then(() => g.saga.journey.endChapter(9)) },
  c11_allies: { main: true, chapter: ch(10), title: 'האור שבפנים', titleEn: 'The Light Within', reward: { xp: 400 }, stages: [
    talk('chief', 'chief_rally', 'עוף/עופי לאיסקרה וגייס/י את הצ׳יף ואת הצי שלו', { marker: P.chief }),
    talk('borga', 'borga_rally', 'עוף/עופי לבר־טורם וגייס/י את המורה בורגה'),
    talk('sera', 'sera_rally', 'עוף/עופי לנמל האפר וגייס/י את המורדים של סרה'),
  ], onComplete: (g) => g.saga.journey.endChapter(10) },
  c12_sky: { main: true, chapter: ch(11), title: 'השמיים הבוערים', titleEn: 'The Burning Sky', reward: { xp: 600 }, stages: [
    reach('עוף/עופי עם בעלי הברית אל פירוס — המערכה האחרונה', P.pyrGate, 60, { onDone: (g) => g.saga.scene('burningSky') }),
    kill('royal', 8, 'פרוץ/פרצי את משמר הריבון', P.pyrHeart),
    kill('sovereign', 1, 'הבס/הביסי את הריבון אזקר וורת׳', P.pyrHeart),
  ], onComplete: (g) => g.saga.scene('finale') },
  // after the end (repeatable): a village in trouble
  free_rescue: { title: 'כפר בצרה', titleEn: 'A Village in Trouble', reward: { xp: 120, items: { coin: 30 } }, stages: [
    { type: 'kill', tag: 'remnant', count: 4, get text() { return `הצל/י את ${OUTER[FREE.at]?.short || 'הכפר'} מחיילי הריבון האחרונים`; }, marker: (g) => g.saga.nearestFoe('remnant') || ground(g, V(OUTER[FREE.at].x, 0, OUTER[FREE.at].z)), onStart: (g) => g.saga.journey.squad('remnant'), onLoad: (g) => g.saga.journey.squad('remnant') },
  ], onComplete: (g) => g.saga.journey.rescued() },
};
const FREE = { at: 'v1' };

// the squads each fight needs (made once; rebuilt when a save is loaded in the middle of it)
const SQUADS = {
  agents: { n: 5, at: P.capPalace, hp: 80, dmg: 9 },
  raiders: { n: 5, at: P.oasis, hp: 80, dmg: 9 },
  besiegers: { n: 8, at: P.gravel, hp: 90, dmg: 10, waves: 3 },
  blackflame: { n: 8, at: P.fort, hp: 100, dmg: 11, waves: 3 },
  engine: { n: 8, at: P.pyrHeart, hp: 110, dmg: 12, waves: 3 },
  royal: { n: 8, at: P.pyrHeart, hp: 120, dmg: 12, waves: 3 },
  remnant: { n: 4, at: (g) => ground(g, V(OUTER[FREE.at].x, 0, OUTER[FREE.at].z)), hp: 90, dmg: 10 },
};

// ---- the scenes ----
export const JOURNEY_SCENES = {
  async capArrive(c, g) {
    const hero = g.player, p = P.capGate(g); c.mood('hope');
    if (hero.mount) hero.mount.dismount(true);
    c.shot(p.clone().add(V(60, 50, 80)), V(OUTER.ecap.x, 30, OUTER.ecap.z), { to: p.clone().add(V(30, 30, 50)), dur: 9, fov: 50 });
    await c.card('בר־טורם', 'בירת ממלכת האדמה', '', 3);
    await c.narrate('Bar Torrem had never fallen. Its walls were so high that the people inside could pretend there was no war at all.', 'בר־טורם מעולם לא נפלה. החומות שלה היו כל כך גבוהות, שהאנשים בפנים יכלו להעמיד פנים שאין מלחמה בכלל.');
    if (g.companion2) { c.closeUp(g.companion2); await c.say(g.companion2, 'Bigger than Iskarra. And nobody is shooting at us. I like it already.', 'יותר גדולה מאיסקרה. ואף אחד לא יורה עלינו. אני כבר אוהב את זה.', { face: 'smile' }); }
  },
  async sandstorm(c, g) {
    c.mood('tension'); const p = P.oasis(g);
    g.sky.setWeather?.('fog'); g.sky.weatherTimer = 200;
    c.shot(p.clone().add(V(-40, 18, 40)), p.clone().setY(p.y + 4), { to: p.clone().add(V(-25, 12, 28)), dur: 7, fov: 50 });
    await c.narrate('The storm came out of nowhere: a wall of red sand, higher than any city. When it passed, raiders were waiting at the oasis.', 'הסופה הגיעה משום מקום: חומה של חול אדום, גבוהה מכל עיר. כשהיא עברה, שודדים חיכו בנווה.');
    if (g.companion) { c.closeUp(g.companion); await c.say(g.companion, 'Arin, behind you! They are wearing the Sovereign\'s mark!', 'ארין, מאחוריך! הם עונדים את הסמל של הריבון!', { face: 'surprised' }); }
  },
  async library(c, g) {
    const hero = g.player; c.mood('mystery'); const p = P.library(g);
    c.shot(p.clone().add(V(8, 4, 8)), p.clone().setY(p.y + 1), { to: p.clone().add(V(5, 3, 5)), dur: 8, fov: 46 });
    await c.narrate('Under the sand, a library older than the kingdoms. And on its last wall, a drawing of a machine with a black sun at its heart.', 'מתחת לחול, ספרייה עתיקה יותר מהממלכות. ועל הקיר האחרון שלה, ציור של מכונה עם שמש שחורה בלב שלה.');
    c.closeUp(hero); await c.say(hero, 'The Eclipse Engine. It puts out every element but fire. Water, earth, air… gone.', 'מנוע הליקוי. הוא מכבה כל יסוד חוץ מאש. מים, אדמה, אוויר… נעלמים.', { face: 'concern' });
    if (g.companion2) { c.closeUp(g.companion2); await c.say(g.companion2, 'And the arrow on the map points to Gravelmoor. They are already marching there.', 'והחץ במפה מצביע על גרייבלמור. הם כבר צועדים לשם.', { face: 'concern' }); }
  },
  async gravelArrive(c, g) {
    c.mood('battle'); const p = P.gravel(g);
    c.shot(p.clone().add(V(-50, 30, 50)), p.clone().setY(p.y + 6), { to: p.clone().add(V(-30, 20, 30)), dur: 7, fov: 52 });
    await c.narrate('Gravelmoor\'s walls were already cracking. Siege towers, fire, and at their head a general in black armour.', 'החומות של גרייבלמור כבר נסדקו. מגדלי מצור, אש, ובראשם גנרלית בשריון שחור.');
    c.after(() => g.hud.banner('המצור על גרייבלמור', 'הגן/הגיני על השער', 4));
  },
  async cassiaDown(c, g, saga) {
    const hero = g.player, s = saga.journey.boss; c.mood('tension');
    if (s?.char) { c.shot(c.rel(s, 1.6, 1.4, 3.4), c.head(s, -0.3), { dur: 5, fov: 40 }); await c.say(s, 'My grandmother burned your temple, monk. She would laugh at me now.', 'סבתא שלי שרפה את המקדש שלך, נזיר. היא הייתה צוחקת עליי עכשיו.', { face: 'angry', anim: null }); }
    c.closeUp(hero); await c.say(hero, 'I am not my past. And you do not have to be yours. Go home, Cassia.', 'אני לא העבר שלי. וגם את לא חייבת להיות שלך. לכי הביתה, קסיה.', { face: 'concern' });
    saga.journey.dropBoss();
  },
  async portArrive(c, g) {
    c.mood('tension'); const p = P.port(g);
    c.shot(p.clone().add(V(40, 22, 40)), p.clone().setY(p.y + 4), { to: p.clone().add(V(26, 14, 26)), dur: 7, fov: 50 });
    await c.card('איי האש', 'נמל האפר', '', 3);
    await c.narrate('Ashport. Black smoke, red banners, and people who looked at the ground when the soldiers passed.', 'נמל האפר. עשן שחור, דגלים אדומים, ואנשים שהסתכלו על הרצפה כשהחיילים עברו.');
  },
  async coreBroken(c, g) {
    c.mood('epic'); const p = P.fort(g);
    c.shot(p.clone().add(V(-30, 16, 30)), p.clone().setY(p.y + 6), { to: p.clone().add(V(-40, 24, 40)), dur: 6, fov: 54 });
    g.audio.play('thunder', null, 0.8); c.shake(0.6); c.flash(0.4);
    await c.narrate('The core of the Engine cracked like an egg of glass. Somewhere in Pyrrhos, the Sovereign felt it - and stood up from his throne.', 'הליבה של המנוע נסדקה כמו ביצת זכוכית. איפשהו בפירוס הריבון הרגיש את זה, וקם מהכס שלו.');
  },
  async sovereignMeet(c, g, saga) {
    const hero = g.player; c.mood('tension');
    const s = await saga.journey.makeBoss('sovereign', SOV, P.pyrHeart(g), true);
    if (hero.mount) hero.mount.dismount(true);
    if (s) { const p = s.pos.clone().add(V(0, 0, 8)); hero.place(p.x, p.z, Math.PI); c.shot(c.rel(s, -2.5, 2.2, 6), c.head(s), { to: c.rel(s, -1.5, 1.9, 4.2), dur: 7, fov: 40 });
      await c.say(s, 'So this is the Avatar. A child. The world waited a hundred years for a child.', 'אז זה האווטאר. ילד. העולם חיכה מאה שנה לילד.');
      c.closeUp(hero, s); await c.say(hero, 'Why? Why burn everything?', 'למה? למה לשרוף הכול?', { face: 'angry' });
      c.closeUp(s, hero); await c.say(s, 'When I was your age, my village burned, and no Avatar came. Nobody came. So I decided: one fire, mine, and order forever.', 'כשהייתי בגיל שלך, הכפר שלי נשרף, ושום אווטאר לא הגיע. אף אחד לא הגיע. אז החלטתי: אש אחת, שלי, וסדר לנצח.');
      c.closeUp(hero, s); await c.say(hero, 'I am here now. And I will not let you.', 'אני פה עכשיו. ואני לא אתן לך.', { face: 'angry' });
      saga.journey.dropBoss(); }
  },
  async shatter(c, g, saga) {
    const hero = g.player, A = g.avatar; c.mood('tension'); c.lock = true;
    c.closeUp(hero); if (A && !A.active) A.begin?.();
    await c.say(hero, 'The Engine is open… now!', 'המנוע פתוח… עכשיו!', { boom: true, anim: null });
    g.audio.play('lightning', hero.pos); c.flash(0.8); c.shake(1);
    await c.narrate('A bolt of lightning from the tower. It struck Arin in the back, and the light in his eyes went out.', 'ברק מהמגדל. הוא פגע בארין בגב, והאור בעיניים שלו כבה.');
    saga.avatarQuiet?.(); g.state.flags.avatarLost = 1; hero.hp = Math.max(1, hero.hp * 0.3);
    if (g.companion) { c.closeUp(g.companion); await c.say(g.companion, 'Arin! Arin, stay with me! Naor, the bison, now!', 'ארין! ארין, תישאר איתי! נאור, הביזון, עכשיו!', { face: 'concern', anim: null }); }
    await c.fade(1, 1);
    await c.narrate('They flew him far away. When he woke, the Avatar State was gone. Only Arin was left.', 'הם הטיסו אותו רחוק. כשהוא התעורר, מצב האווטאר נעלם. נשאר רק ארין.');
  },
  async burningSky(c, g, saga) {
    c.mood('epic'); c.lock = true; const p = P.pyrGate(g);
    c.shot(p.clone().add(V(120, 80, 120)), p.clone().setY(p.y + 10), { to: p.clone().add(V(60, 40, 60)), dur: 9, fov: 56 });
    await c.narrate('Over the eastern sea, the sky burned. Mira led the ships of Iskarra. Borga\'s earthbenders broke the walls. And from inside, Sera\'s people opened the gates.', 'מעל הים המזרחי השמיים בערו. מירה הובילה את הספינות של איסקרה. כשפי האדמה של בורגה שברו את החומות. ומבפנים, האנשים של סרה פתחו את השערים.');
    if (g.companion2) { c.closeUp(g.companion2); await c.say(g.companion2, 'Last time, Arin. Go. We have your back.', 'פעם אחרונה, ארין. לך. אנחנו מאחוריך.', { face: 'smile' }); }
  },
  async reawaken(c, g, saga) {
    const hero = g.player, A = g.avatar; c.lock = true; c.mood('epic');
    c.closeUp(hero); hero.char.browDown = 1;
    await c.narrate('On his knees before the Sovereign, Arin remembered everyone: Sefa, the monks, Mira, Naor, the Bison. Something deep inside opened again.', 'על הברכיים מול הריבון, ארין נזכר בכולם: ספה, הנזירים, מירה, נאור, הביזון. משהו עמוק בפנים נפתח מחדש.');
    delete g.state.flags.avatarLost; if (A) { A.wake?.(2.2, true); }
    await c.wait(1.2); c.flash(0.4); g.audio.play('avatarOn', hero.pos); if (A && !A.active) A.begin?.(); if (A) A.charge = 100;
    await c.say(hero, 'Enough!', 'די!', { boom: true, anim: null, face: 'angry' });
    hero.char.browDown = 0;
  },
  async finale(c, g, saga) {
    const hero = g.player; c.lock = true; c.mood('hope');
    saga.journey.dropBoss(); saga.avatarQuiet?.();
    c.closeUp(hero);
    await c.narrate('The Sovereign\'s fire went out. Not with a blow - Arin took it from him, gently, the way Sera had taught him: like a breath.', 'האש של הריבון כבתה. לא במכה: ארין לקח אותה ממנו, בעדינות, כמו שסרה לימדה אותו, כמו נשימה.');
    await c.say(hero, 'It is over. Nobody else has to burn.', 'זה נגמר. אף אחד לא צריך יותר להישרף.', { anim: null });
    if (g.companion) { c.closeUp(g.companion); await c.say(g.companion, 'You did it, Arin. You really did it.', 'עשית את זה, ארין. באמת עשית את זה.', { face: 'smile' }); }
    if (g.companion2) { c.closeUp(g.companion2); await c.say(g.companion2, 'I would like it written down that I was here. Also that I was very brave.', 'הייתי רוצה שיירשם שהייתי פה. וגם שהייתי אמיץ מאוד.', { face: 'smile' }); }
    await c.narrate('Air, water, earth and fire. For the first time in a hundred years, the world was in balance.', 'אוויר, מים, אדמה ואש. בפעם הראשונה מזה מאה שנה, העולם היה באיזון.');
    await c.fade(1, 1.5);
    c.after(() => saga.journey.credits());
  },
};

// ---------------- the helper ----------------
export class Journey {
  constructor(game, saga) { this.game = game; this.saga = saga; this.boss = null; this._mk = {}; this._chk = 0; this.city = null; this._freeT = 60; }
  get Q() { return this.game.quests; }
  // where the teachers stand
  place() {
    const g = this.game, on = this.saga.ch >= 5 && !this.saga.isPast();
    const fol = new Set(this.followers().map((n) => n.id)); const put = (id, p, yaw) => { const n = g.npcById[id]; if (!n) return; n.setOffstage(!on); if (!on || fol.has(id)) return; n.placeAt(p, yaw); n.home = n.pos.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; n.o.stay = true; };
    try { put('borga', P.capPlaza(g), 0.6); put('sera', P.port(g), 0); } catch (e) { /* the world is not there yet */ }
  }
  // the opening of each chapter: its card, and its first quest
  toCh(i) {
    const g = this.game; g.chapters.complete(i - 1); g.chapters.set(i); this.place();
    const first = { 5: 'c6_gate', 6: 'c7_sand', 7: 'c8_siege', 8: 'c9_isles', 9: 'c10_pyrrhos', 10: 'c11_allies', 11: 'c12_sky' }[i];
    this.saga.scene('chapterOpen').then(() => { if (first && !g.quests.started(first)) g.quests.start(first); });
  }
  endChapter(i) { this.game.save?.auto(); if (i < 11) this.toCh(i + 1); }
  resume() {
    const g = this.game, Q = g.quests, c = this.saga.ch; this.place();
    if (g.flag('gameDone')) { this.free(); return; }
    const chain = { 5: ['c6_gate', 'c6_traitor'], 6: ['c7_sand'], 7: ['c8_siege'], 8: ['c9_isles', 'c9_fort'], 9: ['c10_pyrrhos'], 10: ['c11_allies'], 11: ['c12_sky'] }[c];
    if (!chain) return;
    for (const id of chain) { if (!Q.started(id)) { Q.start(id); return; } if (!Q.done(id)) return; }
    if (c < 11) this.toCh(c + 1); else if (!g.flag('gameDone')) this.saga.scene('finale');
  }
  respawn() { const g = this.game; return g.player.pos.clone(); }
  // ---- the soldiers of each fight ----
  async squad(tag) {
    const g = this.game, S = SQUADS[tag]; if (!S || this._mk[tag]) return; this._mk[tag] = true;
    try {
      for (let i = 0; i < 400 && g.cinema.active; i++) await new Promise((r) => setTimeout(r, 300));
      g.audio.setMood?.('battle');
      const per = S.waves ? Math.ceil(S.n / S.waves) : S.n;
      const at = S.at(g);
      // in waves: the next wave comes when the last one is nearly down
      let left = Math.max(0, S.n - (this._count(tag)) - this._alive(tag));
      while (left > 0) {
        const n = Math.min(left, per, LITE ? 3 : 4);
        const L = await this.saga._soldiers(n, tag, at, { spread: 5, officer: true, dmg: S.dmg });
        for (const s of L || []) { s.aggro = true; s.hp = s.maxHp = S.hp; }
        left -= n; if (left <= 0) break;
        for (let k = 0; k < 600 && this._alive(tag) > 1; k++) await new Promise((r) => setTimeout(r, 500));
        if (!this._questOn(tag)) break;
      }
      if (tag === 'besiegers') { for (let k = 0; k < 900 && !this._isStage('c8_siege', 2); k++) await new Promise((r) => setTimeout(r, 500)); if (this._isStage('c8_siege', 2)) await this.makeBoss('cassia', CASSIA, at, false); }
      if (tag === 'royal') { for (let k = 0; k < 900 && !this._isStage('c12_sky', 2); k++) await new Promise((r) => setTimeout(r, 500)); if (this._isStage('c12_sky', 2)) await this.makeBoss('sovereign', SOV, at, false); }
    } catch (e) { console.warn('squad', tag, e); }
    finally { this._mk[tag] = false; }
  }
  _alive(tag) { return this.game.enemies.filter((e) => e.alive && e.tag === tag).length; }
  _isStage(id, i) { return this.Q.is(id, i); }
  _questOn(tag) { return Object.entries(JOURNEY_QUESTS).some(([id, q]) => this.Q.active.includes(id) && q.stages[this.Q.state[id]?.stage]?.tag === tag); }
  _count(tag) { for (const [id, q] of Object.entries(JOURNEY_QUESTS)) if (this.Q.active.includes(id) && q.stages[this.Q.state[id]?.stage]?.tag === tag) return this.Q.state[id]?.n || 0; return 0; }
  // the two great enemies: Cassia Varn at Gravelmoor, and the Sovereign himself
  async makeBoss(tag, who, at, passive) {
    const g = this.game; if (this.boss?.alive) return this.boss;
    try {
      const sov = tag === 'sovereign';
      const s = await Soldier.create(g, at.clone(), { tag, hp: sov ? (LITE ? 1100 : 1400) : (LITE ? 450 : 560), dmg: sov ? 16 : 13, yaw: 0, head: sov ? 'Male_Adult_09' : 'Female_Adult_09', body: sov ? 'Male_Adult_09' : 'Female_Adult_09', height: sov ? 1.9 : 1.74, cape: 0x120806, capeLen: 1.4, passive,
        prep: (c) => { c.fairSkin?.(0xd8ad8e); if (sov) c.greyHair?.(0.4); dress(c, 'fire', 'leader'); } });
      s.name = who.name; s.nameEn = who.nameEn; s.voice = who.voice; s.boss = true; s.armor = sov ? 0.7 : 0.6; if (!passive) { s.aggro = true; s.state = 'hunt'; }
      if (sov) {
        // beaten once he is on his knees: the Avatar wakes again, and the last of the fight is the Avatar's
        const hit = s.hit.bind(s);
        s.hit = (...a) => { const r = hit(...a); if (!s._woke && s.hp < s.maxHp * 0.4 && g.quests.is('c12_sky', 2)) { s._woke = true; s.passive = true; this.saga.scene('reawaken').then(() => { s.passive = false; s.aggro = true; }); } return r; };
        s.die = () => { s.hp = 1; if (s._beaten || !g.quests.is('c12_sky', 2)) return; s._beaten = true; s.passive = true; s.aggro = false; s.state = 'idle'; g.quests.event('kill', { tag: 'sovereign' }); };
      } else s.die = () => { s.hp = 1; if (s._beaten) return; s._beaten = true; s.passive = true; s.aggro = false; s.state = 'idle'; g.quests.event('kill', { tag }); };
      g.enemies.push(s); this.saga.soldiers.push(s); this.boss = s;
      g.hud?.banner(who.name, sov ? 'הקרב האחרון' : 'נכדתה של המרשלית ששרפה את וינדמיר', 3);
      return s;
    } catch (e) { console.warn('boss', e); return null; }
  }
  dropBoss() { const s = this.boss; if (s) { try { s.remove(); } catch (e) { /* */ } this.game.enemies = this.game.enemies.filter((e) => e !== s); } this.boss = null; }
  // ---- the end: the credits, then the choice ----
  credits() {
    const g = this.game; g.flag('gameDone', 1); g.chapters.complete(11); g.save?.auto();
    for (const e of ['air', 'water', 'earth', 'fire']) try { g.masterGift(e, 10); } catch (e2) { /* */ }
    const el = document.createElement('div'); el.id = 'endCredits';
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000;color:#f2e6c8;font-family:inherit;overflow:hidden;direction:rtl;text-align:center';
    const roll = [
      ['ELEMENTS', 'האגדה של ארין'], ['', ''], ['סוף', 'העולם חזר לאיזון'], ['', ''],
      ['ארין', 'האווטאר, מאסטר ארבעת היסודות'], ['מירה', 'כשפית המים של מפרץ קורן'], ['נאור', 'הממפה, הלוחם, המצחיק'], ['הביזון', 'החבר הכי טוב'],
      ['ספה', 'המורה, שלעולם לא נשכח'], ['המורה נאלה', 'מים'], ['המורה בורגה', 'אדמה'], ['סרה', 'אש'], ['טליה', 'הילדה שמזיזה אבנים'], ['', ''],
      ['תודה ששיחקת', ''],
    ].map(([a, b]) => `<div style="margin:22px 0"><div style="font-size:30px;font-weight:700;letter-spacing:1px">${a}</div><div style="font-size:18px;opacity:.75">${b}</div></div>`).join('');
    el.innerHTML = `<div id="crRoll" style="position:absolute;left:0;right:0;top:100%;transition:transform 38s linear">${roll}</div>
      <div id="crEnd" style="position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px">
        <div style="font-size:34px;font-weight:700">סוף</div><div style="font-size:18px;opacity:.8">מה עכשיו?</div>
        <button id="crGo" style="font-size:20px;padding:14px 28px;border-radius:14px;border:0;background:#e0a040;color:#1a1008">להמשיך לשחק — עולם חופשי</button>
        <button id="crNew" style="font-size:16px;padding:10px 22px;border-radius:12px;border:1px solid #f2e6c8;background:transparent;color:#f2e6c8">להתחיל מההתחלה</button></div>`;
    document.body.appendChild(el);
    const R = el.querySelector('#crRoll'); requestAnimationFrame(() => requestAnimationFrame(() => { R.style.transform = `translateY(-${R.scrollHeight + innerHeight}px)`; }));
    const showEnd = () => { R.style.display = 'none'; el.querySelector('#crEnd').style.display = 'flex'; };
    const t = setTimeout(showEnd, 38500); el.addEventListener('click', () => { clearTimeout(t); showEnd(); }, { once: true });
    el.querySelector('#crGo').onclick = (ev) => { ev.stopPropagation(); el.remove(); this.free(true); };
    el.querySelector('#crNew').onclick = (ev) => { ev.stopPropagation(); if (confirm('להתחיל משחק חדש מההתחלה? ההתקדמות הנוכחית תימחק.')) { try { localStorage.removeItem('elements_save_v1'); } catch (e) { /* */ } location.reload(); } };
  }
  // ---- the free world after the end ----
  free(first) {
    const g = this.game; g.flag('freeWorld', 1); this.buildCity();
    if (first) { g.cinema?._fadeTo?.(0, 1); g.hud?.banner('עולם חופשי', 'אתה הכי חזק בעולם. הצל/י כפרים מחיילי הריבון האחרונים — וכל כפר שניצל מביא אנשים לעיר החדשה שלך, קונקורד', 7); g.save?.auto(); }
  }
  rescued() {
    const g = this.game; const n = (g.state.flags.concord || 0) + 1; g.state.flags.concord = n; this._freeT = rand(90, 150);
    g.hud?.banner('הכפר ניצל!', n < 8 ? `אנשים מהכפר עוברים לגור בקונקורד (${n}/8)` : 'קונקורד שלמה: עיר של כל ארבע הממלכות', 5);
    this.buildCity(); g.save?.auto();
  }
  // Concord: where the four kingdoms meet - it grows with every village saved
  // the city stands on dry, fairly flat ground: the first such place found near the old spot (kept in the save)
  cityAt() {
    const g = this.game, F = g.state.flags, T = g.terrain;
    if (F.concordAt) return ground(g, V(F.concordAt[0], 0, F.concordAt[1]));
    const x0 = OUTER.v5.x - 260, z0 = OUTER.v5.z - 120;
    const dry = (x, z) => { const h0 = T.heightAt(x, z); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; for (const r of [25, 50]) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (T.waterAt(px, pz) !== null || Math.abs(T.heightAt(px, pz) - h0) > 9) return false; } } return T.waterAt(x, z) === null; };
    let at = null;
    for (let r = 0; r <= 600 && !at; r += 60) for (let i = 0, n = Math.max(1, Math.round(r / 30)); i < n; i++) { const a = i / n * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (dry(x, z)) { at = [x, z]; break; } }
    at ||= [x0, z0]; F.concordAt = [Math.round(at[0]), Math.round(at[1])];
    return ground(g, V(at[0], 0, at[1]));
  }
  buildCity() {
    const g = this.game, n = Math.min(8, g.state.flags.concord || 0); if (this.city?.n === n) return;
    if (this.city) { this.city.grp.removeFromParent(); this.city.grp.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
    const grp = new THREE.Group(), c0 = this.cityAt(), M = (col, r = 0.85) => new THREE.MeshStandardMaterial({ color: col, roughness: r });
    const wall = M(0xd8cdb4), roofs = [M(0x3f6e9a, 0.6), M(0x4a7a2c, 0.6), M(0x8a2a1c, 0.6), M(0xd89a30, 0.6)], stone = M(0x9a9282);
    // the tower of the four elements in the middle, with a flame of each colour on top
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 22, 12), stone); tw.position.set(0, 11, 0); grp.add(tw);
    roofs.forEach((m, i) => { const f = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 8), new THREE.MeshStandardMaterial({ color: m.color, emissive: m.color, emissiveIntensity: 0.8 })); const a = i / 4 * 6.283; f.position.set(Math.cos(a) * 2.4, 23.5, Math.sin(a) * 2.4); grp.add(f); });
    // houses: a ring more with each village saved, roofs in the colours of all four kingdoms
    let k = 0;
    for (let r = 0; r < n; r++) { const ring = 16 + (r >> 1) * 13, cnt = 6 + (r >> 1) * 3, off = (r % 2) * Math.PI / cnt;
      for (let i = 0; i < cnt; i++) { const a = off + i / cnt * 6.283, x = Math.cos(a) * ring, z = Math.sin(a) * ring, y = g.terrain.heightAt(c0.x + x, c0.z + z) - c0.y;
        const h = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 5), wall); h.position.set(x, y + 2, z); h.rotation.y = -a; grp.add(h);
        const rf = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.6, 4), roofs[k++ % 4]); rf.position.set(x, y + 5.3, z); rf.rotation.y = -a + Math.PI / 4; grp.add(rf); } }
    grp.position.copy(c0); grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.scene.add(grp); this.city = { grp, n };
    if (!g.flag('concordNamed')) { g.flag('concordNamed', 1); g.hud?.toast?.('🏛️ במקום שבו ארבע הממלכות נפגשות קמה עיר חדשה: קונקורד'); }
  }
  // the teachers who taught him come along: they walk after him, keep out of his fights (and out of the camera's way),
  // and ride on the bison behind him when he flies
  followers() {
    const g = this.game, Q = g.quests, L = [];
    if (Q.done('c4_l2') && this.saga.ch >= 4) L.push('nala');
    if (Q.done('c6_gate')) L.push('borga');
    if (Q.done('c9_isles')) L.push('sera');
    return L.map((id) => g.npcById[id]).filter((n) => n && !n.offstage);
  }
  _follow(dt) {
    const g = this.game, hero = g.player, B = hero.mount, F = this.followers(); if (!F.length) return;
    const fight = g.enemies.some((e) => e.alive && !e.passive && e.pos.distanceTo(hero.pos) < 30);
    F.forEach((n, i) => {
      n.o.stay = false;
      if (B && B.seats?.length > 5) { if (!n.carried) n.carried = { b: B, i: 3 + i }; return; }
      if (n.carried) { const C = n.carried; n.carried = null; n.char.root.quaternion.identity(); n.char.play(null); const side = V(Math.cos(C.b.yaw), 0, -Math.sin(C.b.yaw)).multiplyScalar(3 + i); n.placeAt(C.b.pos.clone().add(side), C.b.yaw); }
      if (n.talking) return;
      const d = n.pos.distanceTo(hero.pos);
      if (d > 70) { const back = V(-Math.sin(hero.yaw), 0, -Math.cos(hero.yaw)).multiplyScalar(5 + i * 1.5); n.placeAt(hero.pos.clone().add(back).add(V((i - 1) * 2, 0, 0)), hero.yaw); return; }
      // in a fight they stand well back, behind the camera's side of things - never between it and him
      const cp = g.camera.position, away = V(hero.pos.x - cp.x, 0, hero.pos.z - cp.z).normalize(), side = V(-away.z, 0, away.x);
      const want = fight ? hero.pos.clone().addScaledVector(side, (i % 2 ? 1 : -1) * (12 + i * 3)).addScaledVector(away, -4)
        : hero.pos.clone().addScaledVector(V(-Math.sin(hero.yaw), 0, -Math.cos(hero.yaw)), 3.5 + i * 1.6).addScaledVector(side, (i - 1) * 1.8);
      if (n.pos.distanceTo(want) > (fight ? 4 : 6) && (!n.path?.length || n.path[0].distanceTo(want) > 3)) n.goTo(want, d > 14 || fight);
    });
  }
  update(dt) {
    const g = this.game; if (!g.cinema.active) try { this._follow(dt); } catch (e) { /* */ }
    if (g.cinema.active || g.dialogue.active) return;
    if ((this._chk -= dt) < 0) { this._chk = 3; const want = this.saga.ch >= 5, B = g.npcById.borga; if (B && B.offstage === want) this.place(); }
    // after the end: now and then, a village in trouble
    if (g.flag('freeWorld') && !this.Q.active.includes('free_rescue') && (this._freeT -= dt) < 0) {
      this._freeT = 9999; FREE.at = pick(['v1', 'v2', 'v3', 'v5', 'oasis', 'etown', 'v4']);
      this.Q.state.free_rescue = { stage: 0, n: 0 }; if (!this.Q.active.includes('free_rescue')) this.Q.active.push('free_rescue');
      try { JOURNEY_QUESTS.free_rescue.stages[0].onStart(g); } catch (e) { /* */ }
      g.hud?.banner('כפר בצרה!', `חיילי הריבון האחרונים תוקפים את ${OUTER[FREE.at]?.short || 'הכפר'}`, 5); g.hud?.questUpdate?.();
    }
  }
}

// a short opening for each chapter: its title card over the land
JOURNEY_SCENES.chapterOpen = async (c, g, saga) => {
  const i = g.chapters.index; await c.fade(1, 0.6); c.mood('hope');
  const hero = g.player; c.shot(hero.pos.clone().add(V(30, 22, 30)), hero.pos.clone().setY(hero.pos.y + 2), { to: hero.pos.clone().add(V(18, 14, 18)), dur: 8, fov: 50 });
  await c.fade(0, 0.8);
  await g.chapters.titleCard(c, i);
  const L = {
    5: ['Earth is next. Bar Torrem, the Earth capital, in the far west.', 'האדמה היא הבאה. בר־טורם, בירת האדמה, במערב הרחוק.'],
    6: ['The plans of the machine lie under the Saffron Waste, in the south.', 'התוכניות של המכונה נמצאות מתחת למדבר הזעפרן, בדרום.'],
    7: ['Gravelmoor is under siege. We have to get there before the wall falls.', 'גרייבלמור במצור. אנחנו חייבים להגיע לפני שהחומה נופלת.'],
    8: ['The last element is fire. And the only place to learn it is the enemy\'s land.', 'היסוד האחרון הוא אש. והמקום היחיד ללמוד אותה הוא ארץ האויב.'],
    9: ['The Engine is almost ready. To Pyrrhos.', 'המנוע כמעט מוכן. לפירוס.'],
    10: ['Without the Avatar State, I am only one boy. But I am not alone.', 'בלי מצב האווטאר, אני רק ילד אחד. אבל אני לא לבד.'],
    11: ['Everyone is ready. It is time to end this war.', 'כולם מוכנים. הגיע הזמן לסיים את המלחמה הזאת.'],
  }[i];
  if (L) { c.closeUp(hero); await c.say(hero, L[0], L[1], { face: 'concern' }); }
};
