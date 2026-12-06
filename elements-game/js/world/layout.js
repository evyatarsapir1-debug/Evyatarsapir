// The map of Sennvale, the starting valley (metres, x east, z south, y up). Every system reads places from here.
export const WORLD_HALF = 500;          // terrain mesh covers ±500 m
export const PLAY_RADIUS = 330;         // beyond this the valley rises into mountains
export const WATER_LEVEL = 0;

export const PLACES = {
  lake:      { x: 115, z: 75, r: 88, name: 'אגם מירוֹמִיר', en: 'Lake Mirrowmere' },
  village:   { x: -55, z: 45, r: 62, h: 3.2, name: 'כפר לוּמֶנְרִיץ׳', en: 'Lumenreach' },
  circle:    { x: -150, z: -70, r: 30, h: 7.5, name: 'מעגל הארבעה', en: 'Circle of Four' },
  highland:  { x: 160, z: -120, r: 95, h: 26, name: 'רמת הרוחות', en: 'Windmere Heights' },
  falls:     { x: 132, z: -22, name: 'מפל הכסף', en: 'Silverfall' },
  shrine:    { x: -25, z: -185, r: 26, h: 14, name: 'המקדש השבור', en: 'The Broken Shrine' },
  dock:      { x: 40, z: 70, name: 'המזח', en: 'Old Pier' },
  grove:     { x: -190, z: 120, r: 50, name: 'חורשת אור־הירח', en: 'Moonpetal Grove' },
  sanctum:   { x: 226, z: -132, r: 27, rise: 64, name: 'מקדש וינדמיר', en: 'Windmere Sanctum' },   // high on a rock spire above the heights
  // the other Sky Sanctums: small temples on the mountain peaks, above the clouds
  airN:      { x: 40, z: -402, r: 24, top: 168, name: 'מקדש האוויר הצפוני', short: 'מקדש האוויר הצפוני', en: 'The Northern Sky Sanctum', sky: true },
  airW:      { x: -176, z: 362, r: 24, top: 160, name: 'מקדש האוויר המערבי', short: 'מקדש האוויר המערבי', en: 'The Western Sky Sanctum', sky: true },
  // the four peoples (regions with their own architecture, people, clothes and music)
  north:     { x: -128, z: -252, r: 40, name: 'אִילְוָרִיס — שבט הגאות הצפוני', short: 'אילווריס', en: 'Ilvaris, the Northern Tide-Clan', region: 'north' },
  glacier:   { x: -60, z: -290, r: 14, name: 'קרחון הדממה', en: 'The Hushed Glacier' },
  south:     { x: 100, z: 238, r: 30, h: 2.3, faceSea: true, name: 'מפרץ קוֹרָן — שבט הגאות הדרומי', short: 'מפרץ קורן', en: 'Corran Bay, the Southern Tide-Clan', region: 'south' },
  earth:     { x: -258, z: -18, r: 46, name: 'וָארוֹ־דוּן — עיר האבן', short: 'וארו־דון', en: 'Varo-Dun, the Stone City', region: 'earth' },
  fire:      { x: 270, z: 92, r: 38, name: 'מצודת הגחלת', short: 'מצודת הגחלת', en: 'Cinderhold', region: 'fire' },
  volcano:   { x: 380, z: 168, name: 'הר האפר', en: 'Mount Ashfall' },
};
// the snowfield of the north (snow on the ground, no grass, a lower snow line on the mountains behind)
export const SNOW = { x: -95, z: -268, r: 72, blend: 46 };
// the snowy south coast around Corran Bay (the southern Tide-Clan lives on the ice by the great sea)
export const SNOW_S = { x: 100, z: 300, r: 80, blend: 80 };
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
