// The map of Sennvale, the starting valley (metres, x east, z south, y up). Every system reads places from here.
export const WORLD_HALF = 500;          // terrain mesh covers ±500 m
export const PLAY_RADIUS = 330;         // beyond this the valley rises into mountains
export const WATER_LEVEL = 0;

export const PLACES = {
  lake:      { x: 115, z: 75, r: 88, name: 'אגם מירוֹמִיר', en: 'Lake Mirrowmere' },
  village:   { x: -55, z: 45, r: 62, h: 3.2, name: 'כפר לוּמֶנְרִיץ׳', en: 'Lumenreach' },
  circle:    { x: -150, z: -70, r: 30, h: 7.5, name: 'מעגל הארבעה', en: 'Circle of Four' },
  highland:  { x: 160, z: -120, r: 95, h: 26, name: 'רמת האוויר', en: 'Windmere Heights' },
  falls:     { x: 132, z: -22, name: 'מפל הכסף', en: 'Silverfall' },
  shrine:    { x: -25, z: -185, r: 26, h: 14, name: 'המקדש השבור', en: 'The Broken Shrine' },
  dock:      { x: 40, z: 70, name: 'המזח', en: 'Old Pier' },
  grove:     { x: -190, z: 120, r: 50, name: 'חורשת אור־הירח', en: 'Moonpetal Grove' },
  sanctum:   { x: 226, z: -132, r: 27, rise: 110, name: 'מקדש וינדמיר', en: 'Windmere Sanctum' },   // high on a rock spire above the heights
  // (two more Sky Sanctums once floated over the peaks here: taken away - they were only scenery, with nothing to do
  //  there; the entries stay so the mountain valleys carved under them keep their shape)
  airN:      { x: 40, z: -402, r: 24, top: 168, removed: true, sky: true },
  airW:      { x: -176, z: 362, r: 24, top: 160, removed: true, sky: true },
  // the four peoples (regions with their own architecture, people, clothes and music): each in its own country beyond
  // the ring of mountains, out through the passes - a real journey from one to the next (650-950 m from Lumenreach)
  north:     { x: -110, z: -820, r: 40, name: 'אִילְוָרִיס — שבט המים הצפוני', short: 'אילווריס', en: 'Ilvaris, the Northern Tide-Clan', region: 'north' },
  glacier:   { x: -40, z: -862, r: 14, name: 'קרחון הדממה', en: 'The Hushed Glacier' },
  south:     { x: -560, z: 457, r: 30, h: 2.3, faceSea: true, name: 'מפרץ קוֹרָן — שבט המים הדרומי', short: 'מפרץ קורן', en: 'Corran Bay, the Southern Tide-Clan', region: 'south' },
  earth:     { x: -850, z: -150, r: 46, name: 'וָארוֹ־דוּן — עיר ממלכת האדמה', short: 'וארו־דון', en: 'Varo-Dun, the Stone City', region: 'earth' },
  fire:      { x: 880, z: 150, r: 150, h: 6, name: 'מצודת אומת האש', short: 'מצודת אומת האש', en: 'Cinderhold', region: 'fire' },
  volcano:   { x: 580, z: 300, name: 'הר האפר', en: 'Mount Ashfall' },
};
// the snowfield of the north (snow on the ground, no grass, a lower snow line on the mountains behind)
export const SNOW = { x: -77, z: -836, r: 72, blend: 46 };
// the snowy south coast around Corran Bay (the southern Tide-Clan lives on the ice by the great sea)
export const SNOW_S = { x: -560, z: 519, r: 80, blend: 80 };
// the great southern sea: the coast runs east-west south of the lake and bends away south at both ends; beyond it,
// open water to the horizon
export const SEA = { z0: 266, curve: 0.0007 };
export const coastZ = (x) => SEA.z0 + SEA.curve * x * x;
// how snowy a place is (0..1): both snowfields, with long soft edges (grass and trees thin out gradually)
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function snowAt(x, z) {
  let k = 0;
  for (const Z of [SNOW, SNOW_S]) k = Math.max(k, 1 - sm(Z.r, Z.r + Z.blend, Math.hypot(x - Z.x, z - Z.z)));
  return k;
}

// dirt paths between places (polylines), they flatten the ground slightly and are drawn as trodden earth
export const PATHS = [
  [[-55, 45], [-80, 10], [-110, -35], [-150, -70]],                 // village -> Circle of Four
  [[-55, 45], [-20, 60], [15, 68], [40, 70]],                        // village -> pier
  [[-55, 45], [-50, 0], [-45, -60], [-35, -120], [-25, -185]],       // village -> broken shrine
  [[-20, 60], [20, 30], [60, 0], [95, -40], [125, -70], [150, -100]],// pier road -> up to the heights (ramp west of the falls)
  [[-55, 45], [-110, 80], [-160, 110], [-190, 120]],                 // village -> grove
];

// the stream on the heights that feeds the waterfall (polyline, on the plateau)
export const STREAM = [[205, -205], [190, -160], [170, -120], [150, -80], [138, -45], [132, -30]];

export const SPAWN = { x: -50, z: 57, yaw: Math.PI };   // in the village square, facing north (the Keeper's hall)

// ---------------- the wide world beyond the valley ----------------
// Sennvale (above) is only the middle of a land about eight kilometres across. Mountain passes lead out of the valley
// to the kingdoms: the frozen north and its great water city on the polar sea, the Earth Realm's plains, rivers and
// walled capital in the west, the Saffron Waste in the south-west, and the volcanic Fire Isles across the eastern sea.
export const OUTER_HALF = 4000;         // the land: ±4 km (the sea runs on past it)
export const TILE = 250;                // streamed terrain tiles (m)
// passes through the ring of mountains around the valley (angle in radians from +x towards +z, half-width in m)
export const PASSES = [
  { a: -1.75, w: 34 },   // north (towards the northern range and the polar sea)
  { a: Math.PI - 0.06, w: 36 },   // west (the Earth Realm)
  { a: 0.05, w: 34 },    // east (down to the eastern sea and the Fire Isles)
  { a: 2.3, w: 30 },     // south-west (the river country and the Saffron Waste)
];
export const OUTER = {
  ncity:   { x: -120, z: -3080, r: 330, h: 5, name: 'איסקרה — בירת שבט המים הצפוני', short: 'איסקרה', en: 'Iskarra, the Northern Capital', kind: 'water' },
  ecap:    { x: -3020, z: -260, r: 430, h: 14, name: 'בר־טורם — בירת ממלכת האדמה', short: 'בר־טורם', en: 'Bar Torrem, the Earth Capital', kind: 'earth' },
  etown:   { x: -1880, z: 1080, r: 170, h: 9, name: 'גרייבלמור', short: 'גרייבלמור', en: 'Gravelmoor', kind: 'earth' },
  fcap:    { x: 2900, z: 80, r: 280, h: 12, name: 'פירוס — בירת אומת האש', short: 'פירוס', en: 'Pyrrhos, the Fire Capital', kind: 'fire' },
  fport:   { x: 2620, z: -1080, r: 150, h: 4, name: 'נמל האפר', short: 'נמל האפר', en: 'Ashport', kind: 'fire' },
  ffort:   { x: 3460, z: 1420, r: 120, h: 18, name: 'מבצר הלהבה השחורה', short: 'המבצר השחור', en: 'Blackflame Fortress', kind: 'fire' },
  // villages on the roads
  v1:      { x: -1250, z: -820, r: 60, name: 'כפר אלונים', short: 'אלונים', en: 'Oakhollow', kind: 'village' },
  v2:      { x: -2250, z: -1450, r: 55, name: 'כפר אבן־טל', short: 'אבן־טל', en: 'Dewstone', kind: 'village' },
  v3:      { x: -1350, z: 420, r: 55, name: 'כפר הטחנות', short: 'הטחנות', en: 'Millbrook', kind: 'village' },
  v4:      { x: 980, z: -1350, r: 50, name: 'מחנה הצפון', short: 'מחנה הצפון', en: 'Frostwatch Camp', kind: 'village' },
  v5:      { x: 1350, z: 520, r: 55, name: 'כפר החוף המזרחי', short: 'חוף מזרחי', en: 'Saltreach', kind: 'village' },
  oasis:   { x: -2700, z: 2250, r: 45, name: 'נווה הזעפרן', short: 'הנווה', en: 'Saffron Oasis', kind: 'village' },
  // landmarks and secrets
  desert:  { x: -2650, z: 2200, r: 950, name: 'מדבר הזעפרן', en: 'The Saffron Waste', kind: 'zone' },
  lakeV:   { x: -1650, z: 1650, r: 260, name: 'אגם ויל', en: 'Lake Veyl', kind: 'lake' },
  peakE:   { x: 1450, z: -1250, top: 330, r: 22, name: 'פסגת הנץ', en: "Hawk's Peak", kind: 'peak' },
  hermit:  { x: 1300, z: -1210, r: 42, h: 120, name: 'מנזר הענן — ביתו של החכם אֵלוּן', short: 'מנזר הענן', en: 'The Cloud Hermitage', kind: 'hermit' },
  ruins:   { x: -600, z: -1500, r: 40, name: 'חורבות העתיקים', en: 'The Elder Ruins', kind: 'secret' },
  cave:    { x: 700, z: -800, r: 20, name: 'מערת הבדולח', en: 'Crystal Cave', kind: 'secret' },
  volE:    { x: 3150, z: 420, name: 'הר הזעם', en: 'Mount Wrath', kind: 'volcano' },
};
// the northern mountain range (a wall across the land with one deep pass for the road north)
export const NRANGE = { z0: -2250, z1: -1700, passX: -140, passW: 60 };
export const NSEA_Z = -3380;            // the polar sea begins here
export const ESEA_X = 2050;             // the eastern sea begins here (the Fire Isles lie in it)
export const ISLES = [ { x: 3000, z: 250, r: 720 }, { x: 2640, z: -1100, r: 330 }, { x: 3470, z: 1420, r: 300 } ];
// rivers (polylines; carved below sea level, so the sea's surface fills them)
export const RIVERS = [
  [[-1500, -1650], [-1600, -1100], [-1850, -600], [-2350, -280], [-2600, 150], [-2300, 700], [-1950, 1250], [-1750, 1500]],   // the Torrem: from the northern range past the capital into Lake Veyl
  [[900, -1650], [700, -2300], [520, -2900], [480, -3450]],                                    // the Frost River to the polar sea
  [[620, 260], [1000, 380], [1450, 600], [1800, 640], [2150, 700]],                             // the Ember Run to the eastern sea
];
// roads from the valley's passes to the cities and villages
export const ROADS = [
  [[-80, -360], [-120, -900], [-140, -1500], [-140, -2000], [-130, -2600], [-120, -2850]],     // north road through the range to Iskarra
  [[-360, -10], [-800, -200], [-1250, -820], [-1800, -700], [-2400, -420], [-2650, -300]],     // west road to Bar Torrem
  [[-1250, -820], [-1700, -1200], [-2250, -1450]],                                             // to Dewstone
  [[-300, 240], [-700, 400], [-1350, 420], [-1700, 800], [-1880, 1000]],                        // south-west road to Gravelmoor
  [[-1880, 1080], [-2300, 1600], [-2650, 2150]],                                                // across the waste to the oasis
  [[360, 20], [800, 250], [1350, 520], [1900, 560]],                                           // east road to the coast (and the ferry to the isles)
  [[-120, -900], [400, -1100], [980, -1350]],                                                   // to Frostwatch Camp
];
