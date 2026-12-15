// The four elements: abilities, the level they unlock at, their cost, cooldown and the body pose used to cast them,
// plus experience curve, skill tree tiers and the elemental combinations.
export const ELEMENTS = {
  water: { he: 'מים', en: 'Water', color: '#3fa9ff', glyph: '💧', style: 'זורם וגמיש: שליטה, הגנה וריפוי. חזק ליד מקורות מים.', perk: 'ריפוי עצמי עדין ושחייה מהירה' },
  fire:  { he: 'אש', en: 'Fire', color: '#ff6a1f', glyph: '🔥', style: 'התקפי ונועז: נזק גבוה, פיצוצים ותנועה מהירה.', perk: 'נזק מוגבר לכשפות התקפה' },
  earth: { he: 'אדמה', en: 'Earth', color: '#9bd14a', glyph: '⛰️', style: 'יציב וכבד: מחסומים, הגנה וכוח הדף אדיר.', perk: 'עמידות גבוהה לנזק' },
  air:   { he: 'אוויר', en: 'Air', color: '#dfeeff', glyph: '🌪️', style: 'קליל ומהיר: הדיפה, מערבולת, להבי רוח וגל אוויר.', perk: 'ארבעה כוחות לחימה של רוח' },
};
export const ORDER = ['water', 'fire', 'earth', 'air'];

// kind: projectile | stream | shield | wall | aoe | dash | heal | pillar | toggle | passive | cone | storm
export const ABILITIES = {
  // ---- water ----
  water_whip:   { el: 'water', he: 'שוט מים', en: 'Water Whip', lvl: 1, cost: 8, cd: 0.7, dmg: 14, kind: 'projectile', pose: 'throw', dur: 0.45, desc: 'אוסף מים מהסביבה ומצליף בהם במטרה.' },
  water_shield: { el: 'water', he: 'מגן מים', en: 'Water Shield', lvl: 1, cost: 20, cd: 8, kind: 'shield', pose: 'sweep', dur: 0.9, time: 6, desc: 'כדור מים מסתובב סביבך ובולע 70% מהנזק.' },
  ice_wall:     { el: 'water', he: 'חומת קרח', en: 'Ice Wall', lvl: 3, cost: 25, cd: 10, kind: 'wall', pose: 'slam', dur: 0.8, desc: 'גבישי קרח צומחים מהקרקע וחוסמים אויבים וכשפות.' },
  healing_tide: { el: 'water', he: 'מי ריפוי', en: 'Healing Tide', lvl: 1, cost: 30, cd: 14, heal: 45, kind: 'heal', pose: 'sweep', dur: 1.4, desc: 'מים זוהרים מרפאים אותך ואת חבריך הקרובים.' },
  ice_path:     { el: 'water', he: 'שביל קרח', en: 'Frost Walk', lvl: 5, cost: 4, cd: 1, kind: 'toggle', pose: 'stomp', dur: 0.5, desc: 'מקפיא את המים מתחת לרגליים - אפשר ללכת על האגם.' },
  tidal_wave:   { el: 'water', he: 'גל גאות', en: 'Tidal Wave', lvl: 7, cost: 45, cd: 18, dmg: 35, kind: 'cone', pose: 'push', dur: 0.9, desc: 'גל אדיר שסוחף את כל מה שלפניך.' },
  // ---- fire ----
  fireball:     { el: 'fire', he: 'כדור אש', en: 'Fireball', lvl: 1, cost: 9, cd: 0.6, dmg: 18, kind: 'projectile', pose: 'throw', dur: 0.4, desc: 'כדור להבות שמתפוצץ בפגיעה.' },
  flame_dash:   { el: 'fire', he: 'זינוק להבה', en: 'Flame Dash', lvl: 1, cost: 15, cd: 4, kind: 'dash', pose: 'push', dur: 0.35, desc: 'התפרצות אנרגיה שמזניקה אותך קדימה ומשאירה שובל אש.' },
  fire_wave:    { el: 'fire', he: 'גל אש', en: 'Fire Wave', lvl: 1, cost: 24, cd: 7, dmg: 26, kind: 'cone', pose: 'push', dur: 0.7, desc: 'קשת של להבות מתפשטת לפניך.' },
  heat_shield:  { el: 'fire', he: 'מגן חום', en: 'Heat Shield', lvl: 1, cost: 20, cd: 9, kind: 'shield', pose: 'shield', dur: 0.6, time: 5, desc: 'הילת חום ששורפת אויבים קרובים ומגנה עליך.' },
  flame_ring:   { el: 'fire', he: 'טבעת אש', en: 'Ring of Fire', lvl: 5, cost: 35, cd: 12, dmg: 30, kind: 'aoe', pose: 'stomp', dur: 0.8, desc: 'טבעת להבות מתפשטת סביבך לכל הכיוונים.' },
  lightning:    { el: 'fire', he: 'ברק', en: 'Lightning', lvl: 7, cost: 40, cd: 10, dmg: 55, kind: 'bolt', pose: 'point', dur: 0.6, desc: 'זרם ברק מהאצבעות אל האויב הקרוב.' },
  // ---- earth ----
  rock_throw:   { el: 'earth', he: 'השלכת סלע', en: 'Rock Throw', lvl: 1, cost: 10, cd: 0.9, dmg: 24, kind: 'projectile', pose: 'lift', dur: 0.75, desc: 'סלע נעקר מהאדמה, מרחף ונזרק במטרה.' },
  stone_wall:   { el: 'earth', he: 'חומת אבן', en: 'Stone Wall', lvl: 1, cost: 20, cd: 8, kind: 'wall', pose: 'slam', dur: 0.8, desc: 'חומת סלעים מתרוממת מהקרקע. אפשר לטפס עליה.' },
  earth_pillar: { el: 'earth', he: 'עמוד אדמה', en: 'Earth Pillar', lvl: 3, cost: 18, cd: 5, kind: 'pillar', pose: 'stomp', dur: 0.6, desc: 'עמוד סלע מזנק מתחת לרגליים ומרים אותך גבוה.' },
  stone_armor:  { el: 'earth', he: 'שריון אבן', en: 'Stone Armor', lvl: 4, cost: 25, cd: 14, kind: 'shield', pose: 'raise', dur: 0.8, time: 8, desc: 'אבנים מרחפות סביבך וחוסמות פגיעות.' },
  quake:        { el: 'earth', he: 'רעידת אדמה', en: 'Tremor', lvl: 5, cost: 35, cd: 12, dmg: 28, kind: 'aoe', pose: 'slam', dur: 0.8, desc: 'הקרקע נסדקת ומקפיצה את האויבים סביבך.' },
  lava_burst:   { el: 'earth', he: 'התפרצות לבה', en: 'Lava Burst', lvl: 7, cost: 45, cd: 16, dmg: 45, kind: 'storm', pose: 'raise', dur: 0.9, desc: 'סדק בוער בקרקע פולט לבה ואבנים מותכות.' },
  // ---- air ----
  air_blast:    { el: 'air', he: 'הדף אוויר', en: 'Air Blast', lvl: 1, cost: 8, cd: 0.6, dmg: 10, kind: 'projectile', pose: 'push', dur: 0.4, knock: 9, desc: 'משב רוח דחוס שהודף כל דבר בדרכו.' },
  air_jump:     { el: 'air', he: 'קפיצת רוח', en: 'Wind Leap', lvl: 1, cost: 6, cd: 0, kind: 'passive', desc: 'קפיצה נוספת באוויר (רווח באוויר).' },
  glide:        { el: 'air', he: 'גלישה', en: 'Glide', lvl: 2, cost: 0, cd: 0, kind: 'passive', desc: 'החזק רווח באוויר כדי לגלוש על הרוח.' },
  wind_dash:    { el: 'air', he: 'צעד רוח', en: 'Gale Step', lvl: 1, cost: 12, cd: 2.5, kind: 'dash', pose: 'push', dur: 0.3, desc: 'תנועה מהירה כמו הרוח, גם באוויר.' },
  wind_shield:  { el: 'air', he: 'מגן רוח', en: 'Wind Barrier', lvl: 1, cost: 20, cd: 9, kind: 'shield', pose: 'sweep', dur: 0.7, time: 5, desc: 'מערבולת סביבך שמסיטה כשפות ואויבים.' },
  cyclone:      { el: 'air', he: 'מערבולת', en: 'Cyclone', lvl: 5, cost: 35, cd: 14, dmg: 8, kind: 'storm', pose: 'raise', dur: 0.8, desc: 'טורנדו שמושך ומרים אויבים.' },
};
// ---- new abilities: the second mode of every element (healing, lightning, metal, flight), new combat moves,
// element dodges, and the rare Bloodbending ----
Object.assign(ABILITIES, {
  // water - combat
  ice_spear:    { el: 'water', he: 'חנית קרח', en: 'Ice Spear', lvl: 1, cost: 14, cd: 2.2, dmg: 30, kind: 'projectile', pose: 'spear', dur: 0.7, desc: 'מים מתגבשים לחנית קרח מעל היד ונזרקים בעוצמה. מאטה את המטרה.' },
  tide_step:    { el: 'water', he: 'צעד גאות', en: 'Tide Step', lvl: 1, cost: 10, cd: 1.6, kind: 'dash', pose: 'push', dur: 0.3, desc: 'התחמקות על גל מים קצר שמשאיר שובל של רסס.' },
  // water - healing mode
  mend:         { el: 'water', he: 'מגע מרפא', en: 'Mending Touch', lvl: 1, cost: 10, cd: 1.1, heal: 12, kind: 'heal', pose: 'heal', dur: 0.6, desc: 'סרט מים זוהר שמרפא אותך או את חבר הקבוצה הפצוע ביותר.' },
  heal_zone:    { el: 'water', he: 'מעיין ריפוי', en: 'Healing Spring', lvl: 1, cost: 35, cd: 16, heal: 9, kind: 'zone', pose: 'raise', dur: 0.9, time: 8, desc: 'מעגל מים זוהרים על הקרקע שמרפא כל מי שעומד בתוכו.' },
  bloodbend:    { el: 'water', he: 'כישוף דם', en: 'Bloodbending', lvl: 5, cost: 15, cd: 6, kind: 'grip', pose: 'claw', dur: 0.6, time: 6, rare: true, desc: 'יכולת נדירה ואסורה: אחיזה בדמות, הרמתה לאוויר והזזתה מצד לצד. לחיצה נוספת משחררת. נפתחת אחרי הפרק הראשון.' },
  // fire - combat
  fire_wall:    { el: 'fire', he: 'חומת אש', en: 'Wall of Fire', lvl: 1, cost: 22, cd: 9, dmg: 10, kind: 'wall', pose: 'wall', dur: 0.7, time: 6, desc: 'שורת להבות גבוהות עולה מהקרקע, שורפת אויבים ובולעת כשפות.' },
  // fire - lightning mode
  thunderstrike:{ el: 'fire', he: 'מכת רעם', en: 'Thunderstrike', lvl: 1, cost: 22, cd: 5, dmg: 45, kind: 'bolt', pose: 'strike', dur: 0.75, desc: 'ברק נופל מהשמיים על נקודת הכיוון ומאיר את כל הסביבה.' },
  storm_call:   { el: 'fire', he: 'זימון סערה', en: 'Call the Storm', lvl: 4, cost: 50, cd: 22, dmg: 40, kind: 'storm', pose: 'raise', dur: 1.2, desc: 'רגע קולנועי: הדמות מתרוממת ומזמנת שרשרת ברקים על כל האויבים סביב.' },
  // earth - combat
  rock_wave:    { el: 'earth', he: 'גל סלעים', en: 'Rock Wave', lvl: 1, cost: 18, cd: 4, dmg: 22, kind: 'cone', pose: 'stomp', dur: 0.6, desc: 'שורת סלעים חדים פורצת מהאדמה ומתקדמת לפניך.' },
  earth_step:   { el: 'earth', he: 'צעד סלע', en: 'Stone Step', lvl: 1, cost: 10, cd: 1.8, kind: 'dash', pose: 'push', dur: 0.3, desc: 'גלישה קצרה על לוח אבן שעולה מהקרקע.' },
  // earth - metal mode
  metal_shards: { el: 'earth', he: 'להבי מתכת', en: 'Iron Shards', lvl: 1, cost: 6, cd: 0.35, dmg: 16, kind: 'shards', pose: 'throw', dur: 0.35, desc: 'מזמן שישה להבי מתכת שמרחפים סביבך. כל לחיצה משגרת להב אחד אל המטרה.' },
  metal_pull:   { el: 'earth', he: 'משיכה מגנטית', en: 'Magnetic Pull', lvl: 1, cost: 16, cd: 5, dmg: 6, kind: 'pull', pose: 'pull', dur: 0.8, desc: 'מושך אליך אויבים וחפצי מתכת מהעולם. גרוטאות שנמשכות הופכות ללהבים.' },
  metal_shield: { el: 'earth', he: 'מגן מתכת', en: 'Iron Bulwark', lvl: 1, cost: 22, cd: 10, kind: 'shield', pose: 'shield', dur: 0.6, time: 6, desc: 'לוחות מתכת מסתובבים סביבך ובולמים 75% מהנזק.' },
  metal_forge:  { el: 'earth', he: 'מבנה מתכת', en: 'Iron Forge', lvl: 3, cost: 30, cd: 12, kind: 'wall', pose: 'wall', dur: 0.8, desc: 'מעצב מגדל מתכת: לוחות מסומררים שעולים מהקרקע ויוצרים מחסה ופלטפורמה.' },
  // air - combat
  air_orb:      { el: 'air', he: 'כדור אוויר', en: 'Air Orb', lvl: 1, cost: 14, cd: 2.5, dmg: 18, kind: 'projectile', pose: 'orb', dur: 0.55, desc: 'כדור רוח דחוס שמתפוצץ למערבולת קטנה ומעיף את כל מה שסביבו.' },
  // air - flight mode
  flight:       { el: 'air', he: 'תעופה', en: 'Flight', lvl: 1, cost: 8, cd: 0.8, kind: 'toggle', pose: 'raise', dur: 0.5, desc: 'להמריא ולעוף בחופשיות: WASD כיוון (לפי המצלמה), רווח עלייה, Ctrl ירידה, Shift מהירות. לחיצה נוספת לנחיתה.' },
});
// ---- airbending: the four combat powers, one on each power button (Power, Shield, Special, Element-hold not used) ----
Object.assign(ABILITIES, {
  air_push:    { el: 'air', he: 'הדיפת אוויר', en: 'Air Push', lvl: 1, cost: 0, cd: 0.55, dmg: 12, kind: 'cone', pose: 'push', dur: 0.45, desc: 'שתי כפות הידיים נדחפות קדימה וזרם אוויר חזק הודף לאחור את כל מי שמולך, עם אבק ועלים.' },
  air_vortex:  { el: 'air', he: 'מערבולת אוויר', en: 'Air Vortex', lvl: 1, cost: 0, cd: 6, dmg: 4, kind: 'storm', pose: 'sweep', dur: 0.8, desc: 'הידיים מסובבות את האוויר ומערבולת נמוכה ורחבה נוצרת במקום שכיוונת: היא מערערת את שיווי המשקל של האויבים ומעיפה אותם הצידה.' },
  wind_blades: { el: 'air', he: 'להבי רוח', en: 'Wind Blades', lvl: 1, cost: 0, cd: 1.3, dmg: 11, kind: 'projectile', pose: 'throw', dur: 0.5, desc: 'שלושה להבי אוויר דקים ומהירים שנזרקים מהידיים לסירוגין ופוגעים מרחוק.' },
  air_wave:    { el: 'air', he: 'גל אוויר', en: 'Great Air Wave', lvl: 1, cost: 0, cd: 9, dmg: 26, kind: 'cone', pose: 'raise', dur: 1.2, desc: 'הדמות אוספת את האוויר סביבה ומשחררת גל רחב ועוצמתי שסוחף את כל האויבים שלפניה קדימה ולצדדים.' },
});
// ---- the great powers: one per element, on the button above the special one ----
Object.assign(ABILITIES, {
  earth_mountain: { el: 'earth', he: 'מכת ההר', en: 'Falling Mountain', lvl: 1, cost: 0, cd: 0.5, dmg: 62, kind: 'grand', pose: 'raise', dur: 1.5, both: true, desc: 'סלעים נקרעים מהאדמה מכל הצדדים, מתאחדים מעל הראש להר אחד ונופלים על האויב.' },
  fire_dragon:    { el: 'fire', he: 'נחש האש', en: 'Fire Serpent', lvl: 1, cost: 0, cd: 0.5, dmg: 60, kind: 'grand', pose: 'raise', dur: 1.1, both: true, desc: 'נחש ענק של אש חיה מתפתל סביבך, מזדקף מעל הראש וצולל אל האויב.' },
  water_arms:     { el: 'water', he: 'זרועות המים', en: 'The Eight Arms', lvl: 1, cost: 0, cd: 0.5, dmg: 24, kind: 'grand', pose: 'raise', dur: 0.9, both: true, desc: 'זרועות של מים צומחות סביבך ומצליפות בכל מי שמתקרב.' },
  great_tornado:  { el: 'air', he: 'סופת טורנדו', en: 'Great Tornado', lvl: 1, cost: 0, cd: 0.5, dmg: 11, kind: 'grand', pose: 'raise', dur: 1.1, both: true, desc: 'טורנדו בגובה מגדל מתקדם אל האויבים, מרים אבק וסלעים ומעיף אותם לאוויר.' },
});
export const GRAND_OF = { air: 'great_tornado', water: 'water_arms', fire: 'fire_dragon', earth: 'earth_mountain' };
// which mode each ability belongs to
export const MODES = {
  water: { combat: { he: 'לחימה', glyph: '⚔' }, special: { he: 'ריפוי', glyph: '✚', en: 'Healing' } },
  fire:  { combat: { he: 'לחימה', glyph: '⚔' }, special: { he: 'ברק', glyph: 'ϟ', en: 'Lightning' } },
  earth: { combat: { he: 'לחימה', glyph: '⚔' }, special: { he: 'מתכת', glyph: '⛓', en: 'Metal' } },
  air:   { combat: { he: 'לחימה', glyph: '⚔' }, special: { he: 'תעופה', glyph: '🕊', en: 'Flight' } },
};
const SPECIAL = new Set(['healing_tide', 'mend', 'heal_zone', 'bloodbend', 'ice_path', 'lightning', 'thunderstrike', 'storm_call', 'metal_shards', 'metal_pull', 'metal_shield', 'metal_forge', 'flight', 'glide']);
for (const [id, A] of Object.entries(ABILITIES)) A.mode = SPECIAL.has(id) ? 'special' : 'combat';
for (const id of ['water_shield', 'ice_wall', 'tide_step', 'heat_shield', 'flame_dash', 'earth_step', 'wind_dash', 'wind_shield', 'air_blast', 'cyclone', 'air_orb', 'metal_shield']) ABILITIES[id].both = true;   // usable in either mode's loadout
ABILITIES.lightning.cd = 1.6; ABILITIES.lightning.cost = 14; ABILITIES.lightning.dmg = 26; ABILITIES.lightning.lvl = 1; ABILITIES.lightning.desc = 'זרם ברק מהאצבעות שקופץ בין עד שלושה אויבים ומאיר את הסביבה.';
// the five control roles
export const ROLES = [
  { id: 'primary', he: 'ראשית', key: 'LMB' }, { id: 'secondary', he: 'שנייה', key: 'Q' }, { id: 'defense', he: 'הגנה', key: 'F' },
  { id: 'dodge', he: 'התחמקות', key: 'C' }, { id: 'special', he: 'מיוחדת', key: 'R' },
];
// default loadouts [primary, secondary, defense, dodge, special] for each element and mode
export const LOADOUTS = {
  water: { combat: ['water_whip', 'ice_spear', 'water_shield', 'tide_step', 'tidal_wave'], special: ['mend', 'healing_tide', 'water_shield', 'tide_step', 'heal_zone'] },
  fire:  { combat: ['fireball', 'fire_wave', 'fire_wall', 'flame_dash', 'flame_ring'], special: ['lightning', 'thunderstrike', 'heat_shield', 'flame_dash', 'storm_call'] },
  earth: { combat: ['rock_throw', 'rock_wave', 'stone_wall', 'earth_step', 'quake'], special: ['metal_shards', 'metal_pull', 'metal_shield', 'earth_step', 'metal_forge'] },
  air:   { combat: ['air_blast', 'air_orb', 'wind_shield', 'wind_dash', 'cyclone'], special: ['air_blast', 'air_orb', 'wind_shield', 'wind_dash', 'flight'] },
};
export const DEFAULT_SLOTS = LOADOUTS;
// training challenges per element and mode (complete for experience and a free skill point)
export const TRIALS = {
  'water.combat': { he: 'פגע/י ב־5 מטרות או אויבים עם חנית קרח', goal: 5 }, 'water.special': { he: 'רפא/י 150 נקודות חיים', goal: 150 },
  'fire.combat': { he: 'פגע/י 8 פעמים בכשפי אש', goal: 8 }, 'fire.special': { he: 'פגע/י 6 פעמים בברק', goal: 6 },
  'earth.combat': { he: 'פגע/י 5 פעמים עם גל סלעים', goal: 5 }, 'earth.special': { he: 'משוך/משכי 3 גרוטאות מתכת', goal: 3 },
  'air.combat': { he: 'הדוף/הדפי 6 מטרות או אויבים', goal: 6 }, 'air.special': { he: 'עוף/עופי 300 מטר', goal: 300 },
};
// spell ladder: the order in which each element's spells open. Level 1 = the first two, then one new spell per level.
export const LADDER = {
  air: ['air_blast', 'wind_dash', 'air_orb', 'wind_shield', 'cyclone', 'glide'],
  water: ['water_whip', 'water_shield', 'ice_spear', 'tide_step', 'ice_wall', 'healing_tide', 'heal_zone', 'ice_path', 'tidal_wave'],
  fire: ['fireball', 'flame_dash', 'fire_wave', 'heat_shield', 'fire_wall', 'flame_ring', 'thunderstrike', 'storm_call'],
  earth: ['rock_throw', 'stone_wall', 'rock_wave', 'earth_step', 'earth_pillar', 'stone_armor', 'metal_pull', 'quake', 'metal_shield', 'metal_forge', 'lava_burst'],
};
// the "special" button of each element (its signature power, there from the moment the element awakens)
ABILITIES.avatar_burst = { el: 'air', he: 'מכת ארבעת היסודות', en: 'Four-Element Strike', lvl: 1, cost: 0, cd: 5, dmg: 34, kind: 'aoe', pose: 'raise', dur: 0.9, mode: 'special', desc: 'רק במצב האווטאר: אש, מים, אדמה ואוויר מתפרצים יחד סביבך.' };
export const SPECIAL_OF = { air: 'flight', water: 'bloodbend', fire: 'lightning', earth: 'metal_shards' };
export const BASIC_OF = { air: 'air_blast', water: 'water_whip', fire: 'fireball', earth: 'rock_throw' };
// the other elements are locked at first and awaken as the starting element levels up
export const UNLOCK_LEVELS = [2, 3, 4];
export const XP_CURVE = (lvl) => Math.round(40 * Math.pow(lvl, 1.45));   // xp needed for lvl -> lvl+1
export const MAX_LEVEL = 10;
// combinations: two elements meeting in the world make something new (unlocked through the story / levels)
export const COMBOS = {
  firestorm: { a: 'fire', b: 'air', he: 'סערת אש', en: 'Firestorm', desc: 'כדור אש או גל אש שנכנסים למערבולת או להדף אוויר הופכים לטורנדו בוער.' },
  steam:     { a: 'water', b: 'fire', he: 'פרץ קיטור', en: 'Steam Burst', desc: 'מים פוגשים אש: ענן קיטור לוהט שמשתק אויבים.' },
  magma:     { a: 'earth', b: 'fire', he: 'מטאור מותך', en: 'Molten Meteor', desc: 'סלע שעובר דרך להבות נהיה סלע לבה מתפוצץ.' },
  frost:     { a: 'water', b: 'air', he: 'סופת כפור', en: 'Frost Gale', desc: 'הדף אוויר דרך מים או קרח מעיף רסיסי קרח קופאים.' },
  mud:       { a: 'earth', b: 'water', he: 'מלכודת בוץ', en: 'Mudsnare', desc: 'מים על סלע או רעידה ליד מים יוצרים בוץ שמאט אויבים.' },
  sandstorm: { a: 'earth', b: 'air', he: 'סופת חול', en: 'Sandstorm', desc: 'מערבולת או הדף אוויר מעל אדמה סדוקה מרימים סופת חול.' },
};
