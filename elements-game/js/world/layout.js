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
  sanctum:   { x: 226, z: -132, r: 27, name: 'מקדש וינדמיר', en: 'Windmere Sanctum' },
};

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
