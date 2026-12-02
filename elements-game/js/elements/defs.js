// The four elements: abilities, the level they unlock at, their cost, cooldown and the body pose used to cast them,
// plus experience curve, skill tree tiers and the elemental combinations.
export const ELEMENTS = {
  water: { he: 'מים', en: 'Water', color: '#3fa9ff', glyph: '💧', style: 'זורם וגמיש: שליטה, הגנה וריפוי. חזק ליד מקורות מים.', perk: 'ריפוי עצמי עדין ושחייה מהירה' },
  fire:  { he: 'אש', en: 'Fire', color: '#ff6a1f', glyph: '🔥', style: 'התקפי ונועז: נזק גבוה, פיצוצים ותנועה מהירה.', perk: 'נזק מוגבר לכשפות התקפה' },
  earth: { he: 'אדמה', en: 'Earth', color: '#9bd14a', glyph: '⛰️', style: 'יציב וכבד: מחסומים, הגנה וכוח הדף אדיר.', perk: 'עמידות גבוהה לנזק' },
  air:   { he: 'אוויר', en: 'Air', color: '#dfeeff', glyph: '🌪️', style: 'קליל ומהיר: תנועה, קפיצות כפולות, גלישה והדיפה.', perk: 'קפיצה כפולה וגלישה' },
};
export const ORDER = ['water', 'fire', 'earth', 'air'];

// kind: projectile | stream | shield | wall | aoe | dash | heal | pillar | toggle | passive | cone | storm
export const ABILITIES = {
  // ---- water ----
  water_whip:   { el: 'water', he: 'שוט מים', en: 'Water Whip', lvl: 1, cost: 8, cd: 0.7, dmg: 14, kind: 'projectile', pose: 'throw', dur: 0.45, desc: 'אוסף מים מהסביבה ומצליף בהם במטרה.' },
  water_shield: { el: 'water', he: 'מגן מים', en: 'Water Shield', lvl: 2, cost: 20, cd: 8, kind: 'shield', pose: 'sweep', dur: 0.9, time: 6, desc: 'כדור מים מסתובב סביבך ובולע 70% מהנזק.' },
  ice_wall:     { el: 'water', he: 'חומת קרח', en: 'Ice Wall', lvl: 3, cost: 25, cd: 10, kind: 'wall', pose: 'slam', dur: 0.8, desc: 'גבישי קרח צומחים מהקרקע וחוסמים אויבים וכשפות.' },
  healing_tide: { el: 'water', he: 'מי ריפוי', en: 'Healing Tide', lvl: 4, cost: 30, cd: 14, heal: 45, kind: 'heal', pose: 'sweep', dur: 1.4, desc: 'מים זוהרים מרפאים אותך ואת חבריך הקרובים.' },
  ice_path:     { el: 'water', he: 'שביל קרח', en: 'Frost Walk', lvl: 5, cost: 4, cd: 1, kind: 'toggle', pose: 'stomp', dur: 0.5, desc: 'מקפיא את המים מתחת לרגליים - אפשר ללכת על האגם.' },
  tidal_wave:   { el: 'water', he: 'גל גאות', en: 'Tidal Wave', lvl: 7, cost: 45, cd: 18, dmg: 35, kind: 'cone', pose: 'push', dur: 0.9, desc: 'גל אדיר שסוחף את כל מה שלפניך.' },
  // ---- fire ----
  fireball:     { el: 'fire', he: 'כדור אש', en: 'Fireball', lvl: 1, cost: 9, cd: 0.6, dmg: 18, kind: 'projectile', pose: 'throw', dur: 0.4, desc: 'כדור להבות שמתפוצץ בפגיעה.' },
  flame_dash:   { el: 'fire', he: 'זינוק להבה', en: 'Flame Dash', lvl: 2, cost: 15, cd: 4, kind: 'dash', pose: 'push', dur: 0.35, desc: 'התפרצות אנרגיה שמזניקה אותך קדימה ומשאירה שובל אש.' },
  fire_wave:    { el: 'fire', he: 'גל אש', en: 'Fire Wave', lvl: 3, cost: 24, cd: 7, dmg: 26, kind: 'cone', pose: 'push', dur: 0.7, desc: 'קשת של להבות מתפשטת לפניך.' },
  heat_shield:  { el: 'fire', he: 'מגן חום', en: 'Heat Shield', lvl: 4, cost: 20, cd: 9, kind: 'shield', pose: 'shield', dur: 0.6, time: 5, desc: 'הילת חום ששורפת אויבים קרובים ומגנה עליך.' },
  flame_ring:   { el: 'fire', he: 'טבעת אש', en: 'Ring of Fire', lvl: 5, cost: 35, cd: 12, dmg: 30, kind: 'aoe', pose: 'stomp', dur: 0.8, desc: 'טבעת להבות מתפשטת סביבך לכל הכיוונים.' },
  lightning:    { el: 'fire', he: 'ברק', en: 'Lightning', lvl: 7, cost: 40, cd: 10, dmg: 55, kind: 'bolt', pose: 'point', dur: 0.6, desc: 'זרם ברק מהאצבעות אל האויב הקרוב.' },
  // ---- earth ----
  rock_throw:   { el: 'earth', he: 'השלכת סלע', en: 'Rock Throw', lvl: 1, cost: 10, cd: 0.9, dmg: 24, kind: 'projectile', pose: 'lift', dur: 0.75, desc: 'סלע נעקר מהאדמה, מרחף ונזרק במטרה.' },
  stone_wall:   { el: 'earth', he: 'חומת אבן', en: 'Stone Wall', lvl: 2, cost: 20, cd: 8, kind: 'wall', pose: 'slam', dur: 0.8, desc: 'חומת סלעים מתרוממת מהקרקע. אפשר לטפס עליה.' },
  earth_pillar: { el: 'earth', he: 'עמוד אדמה', en: 'Earth Pillar', lvl: 3, cost: 18, cd: 5, kind: 'pillar', pose: 'stomp', dur: 0.6, desc: 'עמוד סלע מזנק מתחת לרגליים ומרים אותך גבוה.' },
  stone_armor:  { el: 'earth', he: 'שריון אבן', en: 'Stone Armor', lvl: 4, cost: 25, cd: 14, kind: 'shield', pose: 'raise', dur: 0.8, time: 8, desc: 'אבנים מרחפות סביבך וחוסמות פגיעות.' },
  quake:        { el: 'earth', he: 'רעידת אדמה', en: 'Tremor', lvl: 5, cost: 35, cd: 12, dmg: 28, kind: 'aoe', pose: 'slam', dur: 0.8, desc: 'הקרקע נסדקת ומקפיצה את האויבים סביבך.' },
  lava_burst:   { el: 'earth', he: 'התפרצות לבה', en: 'Lava Burst', lvl: 7, cost: 45, cd: 16, dmg: 45, kind: 'storm', pose: 'raise', dur: 0.9, desc: 'סדק בוער בקרקע פולט לבה ואבנים מותכות.' },
  // ---- air ----
  air_blast:    { el: 'air', he: 'הדף אוויר', en: 'Air Blast', lvl: 1, cost: 8, cd: 0.6, dmg: 10, kind: 'projectile', pose: 'push', dur: 0.4, knock: 9, desc: 'משב רוח דחוס שהודף כל דבר בדרכו.' },
  air_jump:     { el: 'air', he: 'קפיצת רוח', en: 'Wind Leap', lvl: 1, cost: 6, cd: 0, kind: 'passive', desc: 'קפיצה נוספת באוויר (רווח באוויר).' },
  glide:        { el: 'air', he: 'גלישה', en: 'Glide', lvl: 2, cost: 0, cd: 0, kind: 'passive', desc: 'החזק רווח באוויר כדי לגלוש על הרוח.' },
  wind_dash:    { el: 'air', he: 'צעד רוח', en: 'Gale Step', lvl: 3, cost: 12, cd: 2.5, kind: 'dash', pose: 'push', dur: 0.3, desc: 'תנועה מהירה כמו הרוח, גם באוויר.' },
  wind_shield:  { el: 'air', he: 'מגן רוח', en: 'Wind Barrier', lvl: 4, cost: 20, cd: 9, kind: 'shield', pose: 'sweep', dur: 0.7, time: 5, desc: 'מערבולת סביבך שמסיטה כשפות ואויבים.' },
  cyclone:      { el: 'air', he: 'מערבולת', en: 'Cyclone', lvl: 5, cost: 35, cd: 14, dmg: 8, kind: 'storm', pose: 'raise', dur: 0.8, desc: 'טורנדו שמושך ומרים אויבים.' },
};
export const XP_CURVE = (lvl) => Math.round(60 * Math.pow(lvl, 1.55));   // xp needed for lvl -> lvl+1
export const MAX_LEVEL = 10;
// default loadout per element: [click, Q, F, R]
export const DEFAULT_SLOTS = {
  water: ['water_whip', 'water_shield', 'ice_wall', 'healing_tide'],
  fire: ['fireball', 'flame_dash', 'fire_wave', 'heat_shield'],
  earth: ['rock_throw', 'stone_wall', 'earth_pillar', 'stone_armor'],
  air: ['air_blast', 'wind_dash', 'wind_shield', 'cyclone'],
};
// combinations: two elements meeting in the world make something new (unlocked through the story / levels)
export const COMBOS = {
  firestorm: { a: 'fire', b: 'air', he: 'סערת אש', en: 'Firestorm', desc: 'כדור אש או גל אש שנכנסים למערבולת או להדף אוויר הופכים לטורנדו בוער.' },
  steam:     { a: 'water', b: 'fire', he: 'פרץ קיטור', en: 'Steam Burst', desc: 'מים פוגשים אש: ענן קיטור לוהט שמשתק אויבים.' },
  magma:     { a: 'earth', b: 'fire', he: 'מטאור מותך', en: 'Molten Meteor', desc: 'סלע שעובר דרך להבות נהיה סלע לבה מתפוצץ.' },
  frost:     { a: 'water', b: 'air', he: 'סופת כפור', en: 'Frost Gale', desc: 'הדף אוויר דרך מים או קרח מעיף רסיסי קרח קופאים.' },
  mud:       { a: 'earth', b: 'water', he: 'מלכודת בוץ', en: 'Mudsnare', desc: 'מים על סלע או רעידה ליד מים יוצרים בוץ שמאט אויבים.' },
  sandstorm: { a: 'earth', b: 'air', he: 'סופת חול', en: 'Sandstorm', desc: 'מערבולת או הדף אוויר מעל אדמה סדוקה מרימים סופת חול.' },
};
