// City layout: deterministic data describing every block, building, prop, road and parking spot.
// Rendering (chunks) and physics (colliders) are both built from this data, so what you see is what you hit.
import { RNG, hash2 } from '../core/rng.js';

export const P = 100;            // distance between parallel road centerlines
export const N = 10;             // blocks per axis -> city is 1km x 1km
export const ROAD_HALF = 7;      // half width of the asphalt
export const LANE_OFFSET = 2.25; // driving lane center offset from road centerline
export const PARK_OFFSET = 5.6;  // curb parking lane offset
export const SIDEWALK = 4;
export const CURB_H = 0.15;
export const CITY_SIZE = N * P;

export const BEACH = { promenadeX0: 1007, promenadeX1: 1022, sandX1: 1090 };
export const AIRPORT = { x0: -660, x1: -40, z0: 300, z1: 720 };
export const RAIL = { z: 1046, platformZ0: 1010, platformZ1: 1036, platformX0: 410, platformX1: 590 };

// Block type map (rows = z from north to south, columns = x from west to east)
// D downtown, C commercial, A apartments, H houses, I industrial, P park, S plaza,
// G gas station, M garage, T train station, B beachfront
const MAP = [
  'HHHPHHAACB',
  'HHHHAACpCB',
  'HmHACCCCAB',
  'AACDDDDCMB',
  'ACGDDDDCCB',
  'HACDDSDCGB',
  'HACDDDDCAB',
  'IIMCCAPAAB',
  'IIICGAAHVP',
  'IIIACTCHHB',
];
// South Los Antos: a whole new district past the railway (z 1100-2000) - roomy streets, homes and parks, two shopping
// streets with a few towers, an industrial corner. Fewer shops, more space.
// Its shape is its own: the coast bites into the south-east and south-west corners (Q = sea, with a beach).
const MAP_S = [
  'HHCPAAHCPH',
  'HAHAACAHCA',
  'CAADDAHAPC',
  'HAADDAACHQ',
  'PCAHHHAHQQ',
  'HHACGAAHPQ',
  'QIHHPHCAAQ',
  'QIIHHCAMQQ',
  'QQIHCPHQQQ',
];

const DISTRICTS = {
  D: 'מרכז העיר — רובע המגדלים',
  S: 'כיכר העירייה',
  C: 'רחוב השוק',
  A: 'שכונת רמת הים',
  H: 'שכונת הגפנים',
  I: 'אזור התעשייה',
  P: 'פארק',
  G: 'תחנת דלק',
  M: 'מוסך',
  T: 'התחנה המרכזית',
  B: 'טיילת החוף',
  V: 'וילת החוף — הבית שלי',
  U: 'לונה פארק המרינה',
  p: 'תחנת המשטרה',
  m: 'בית החולים',
  J: 'בל־ריב, צרפת',
  E: 'כיכר מגדל הברזל',
};

const SHOP_NAMES = [
  'קפה גלים', 'פיצה נמל', 'סופר השכונה', 'מאפיית הבוקר', 'ספרים ועוד',
  'פרחי הים', 'בורגר חוף', 'מספרת סטייל', 'חדר כושר אנרגיה', 'אלקטרו פלוס',
  'נעלי הצעד', 'בית הקפה הירוק', 'מסעדת הנמל', 'סושי גל', 'מתנות אור',
  'משקפי עין', 'פארם העיר', 'צעצועי קשת', 'יין ושמש', 'מכולת אבי',
];
export const SPECIAL_SIGNS = ['פלאפל הכיכר', 'גלידת שקיעה', 'בגדי רחוב', 'חנות בגדים', 'תחנת רכבת מרכזית', 'מוסך לוס אנטוס', 'דלק+', 'נמל התעופה לוס אנטוס', 'מגדל לוס אנטוס', 'בית העירייה', 'מחסני הנמל', 'בית קפה החוף', 'קניון העיר', 'חניון', 'חוות השקד', 'מנהרת הרכס', 'חנות נשקים', 'צ׳ק-אין', 'שער 1', 'שער 2', 'שער 3', 'שירותים', 'דיוטי פרי', 'קפה טרמינל', 'מסוע מזוודות', 'האנגר לוס אנטוס', 'מגדל פיקוח', 'הגעות', 'ספריית העיר', 'הבית שלי', 'בסיס צבאי', 'מפקדה', 'מגורי חיילים', 'מרכז שליטה', 'האנגר', 'מוסך צבאי', 'בולנז׳רי', 'קפה דה לה פלאס', 'פטיסרי', 'ביסטרו', 'בוטיק', 'מסוף בל־ריב', 'תחנת משטרה', 'בית חולים', 'סוכנות רכב', 'הבנק המרכזי', 'בנק הנמל', 'בנק השכונה', 'בנק מגדל הזהב', 'נץ שטח', 'טיטאן ציוד', 'מבצע השבוע', 'פנסים', 'מצנחים', 'ערכות תיקון', 'חטיפים ושתייה', 'מוצרי חשמל', 'נמל התעופה בל־ריב', 'תאי מעצר', 'חדר חקירות', 'כיתת הדרכה', 'משרד', 'חדר אשפוז', 'מיון', 'קבלת קהל', 'קבלה · מיון', 'תיקון רכבים', 'חנות תכשיטים'];
export const ALL_SIGNS = [...SHOP_NAMES, ...SPECIAL_SIGNS];

const PASTELS = [0xf2e3c6, 0xe8d1b5, 0xd9c8a9, 0xf0d9c0, 0xc9d6df, 0xe4c9b6, 0xd8e2cf, 0xefe6d8, 0xd4b8a0, 0xbfcfd9];
const TOWER_TINTS = [0x9fb8cc, 0x7f9bb5, 0xa9b9c4, 0x8aa3a8, 0xb7c4cf, 0x6f8aa3, 0xc4ccd2];
const BRICK = [0xa65a45, 0x9b4f3c, 0xb26b4f, 0x8c5040];
const ROOF_COLORS = [0xa04a35, 0x8a3f30, 0x5d5b5a, 0x7a4a33, 0x3f4b57];

// Los Antos has 6 clothes shops, 6 weapons shops, one falafel place on the square and two car-repair shops
export const FORCED_SHOPS = {
  '1,4': 'חנות בגדים', '3,7': 'חנות בגדים', '3,8': 'חנות נשקים', '9,5': 'חנות נשקים',
  // spread out: half of the clothes and gun shops are in South Los Antos now
  '2,11': 'חנות בגדים', '9,13': 'חנות בגדים', '3,16': 'חנות בגדים', '7,11': 'חנות נשקים', '0,13': 'חנות נשקים', '4,19': 'חנות נשקים',
  '8,12': 'תיקון רכבים', '4,7': 'תיקון רכבים',
  '8,3': 'סוכנות רכב', '5,18': 'ספריית העיר', '1,15': 'גלידת שקיעה', '7,5': 'חנות בגדים', '7,6': 'פלאפל הכיכר', '7,4': 'אלקטרו פלוס', '2,5': 'חנות נשקים', '2,6': 'מספרת סטייל',
  '5,12': 'חנות תכשיטים', '6,17': 'חנות תכשיטים' };   // two jewellery shops in South Los Antos

// Four banks, each its own design and size, built into existing city blocks (no special shops there).
// Each can be entered and robbed in a fictional heist mission (see game/heist.js).
export const BANKS = [
  { id: 'central', key: '3,3', name: 'הבנק המרכזי', loot: 500000, style: 'classic', x: 332, z: 330, w: 38, d: 30, h: 14, color: 0xe7dcc2, wallStyle: 'concrete' },
  { id: 'harbor', key: '7,14', name: 'בנק הנמל', loot: 200000, style: 'harbor', x: 765, z: 1431, w: 30, d: 24, h: 9, color: 0xc8dbe6, wallStyle: 'glass' },
  { id: 'local', key: '2,13', name: 'בנק השכונה', loot: 150000, style: 'local', x: 250, z: 1320, w: 21, d: 17, h: 6.5, color: 0xb26b4f, wallStyle: 'brick' },
  { id: 'gold', key: '6,3', name: 'בנק מגדל הזהב', loot: 750000, style: 'gold', x: 640, z: 336, w: 42, d: 34, h: 46, color: 0x6f6146, wallStyle: 'glass' },
];

// The player's own beach villa (block 8,8): house, pool deck, garden, two cars in the driveway.
export const VILLA = { bx: 8, bz: 8, x: 850, z: 832, w: 26, d: 15, h: 7.6, door: { x: 850, z: 824.2 } };
export const POOLS = [{ x: 850, z: 864, w: 16, d: 8 }];

export function blockType(bx, bz) {
  if (bx >= 0 && bx < N && bz >= 11 && bz <= 19) return MAP_S[bz - 11][bx];   // South Los Antos
  if (bx < 0 || bz < 0 || bx >= N || bz >= N) return null;
  return MAP[bz][bx];
}

export const DISTRICT_NAMES = DISTRICTS;

// ---------------------------------------------------------------------------
// Block generation
// ---------------------------------------------------------------------------
function addBox(list, b) { list.push(b); return b; }

function perimeterBuildings(rng, ox, oz, opts, out) {
  // Places buildings around the 4 edges of the buildable square [ox+11, ox+89]
  const a = 11, bnd = 89;
  const depth = opts.depth;
  const sides = [
    { face: 'n', along: 'x', from: a, to: bnd, fixed: a, dirSign: 1 },
    { face: 's', along: 'x', from: a, to: bnd, fixed: bnd, dirSign: -1 },
    { face: 'w', along: 'z', from: a + depth, to: bnd - depth, fixed: a, dirSign: 1 },
    { face: 'e', along: 'z', from: a + depth, to: bnd - depth, fixed: bnd, dirSign: -1 },
  ];
  for (const s of sides) {
    let p = s.from;
    while (p < s.to - 6) {
      let len = rng.float(opts.minFront, opts.maxFront);
      if (s.to - (p + len) < opts.minFront) len = s.to - p;
      const gap = rng.chance(opts.gapChance || 0) ? rng.float(3, 6) : 0;
      const center = p + len / 2;
      const d = depth * rng.float(0.85, 1);
      const h = rng.float(opts.minH, opts.maxH);
      let cx, cz, w, dd;
      if (s.along === 'x') { cx = ox + center; cz = oz + s.fixed + s.dirSign * d / 2; w = len - 0.6; dd = d; }
      else { cz = oz + center; cx = ox + s.fixed + s.dirSign * d / 2; dd = len - 0.6; w = d; }
      const b = {
        x: cx, z: cz, w, d: dd, h, face: s.face,
        style: rng.pick(opts.styles), color: rng.pick(opts.colors),
        storefront: opts.storefront && rng.chance(0.85),
      };
      if (b.storefront) b.sign = rng.pick(SHOP_NAMES);
      addBox(out, b);
      p += len + gap;
    }
  }
}

function faceVector(face) {
  switch (face) {
    case 'n': return [0, -1];
    case 's': return [0, 1];
    case 'w': return [-1, 0];
    default: return [1, 0];
  }
}

export function generateBlock(bx, bz, type = blockType(bx, bz)) {
  const rng = new RNG(hash2(bx, bz, 7));
  const ox = bx * P, oz = bz * P;
  const blk = { bx, bz, type, ox, oz, buildings: [], props: [], parking: [], ground: 'concrete', paths: [] };
  const B = blk.buildings, PR = blk.props;
  const cx = ox + 50, cz = oz + 50;

  const parkingGrid = (x0, z0, cols, rows, rot = 0) => {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      blk.parking.push({ x: x0 + i * 3.4, z: z0 + j * 6.5, rot });
    }
  };

  switch (type) {
    case 'D': {
      blk.ground = 'plaza';
      const layoutKind = rng.int(0, 2);
      if (layoutKind === 0) {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          const w = rng.float(28, 34), d = rng.float(28, 34);
          const x = ox + 11 + 19 + i * 40, z = oz + 11 + 19 + j * 40;
          const h = rng.float(45, 150);
          B.push({ x, z, w, d, h, style: rng.pick(['glass', 'office', 'glass']), color: rng.pick(TOWER_TINTS), face: j === 0 ? 'n' : 's', tower: true, setback: rng.chance(0.5) });
        }
      } else {
        const w = rng.float(40, 52), d = rng.float(40, 52);
        const h = rng.float(110, 190);
        B.push({ x: cx, z: cz, w, d, h, style: 'glass', color: rng.pick(TOWER_TINTS), face: 'n', tower: true, setback: true, sign: bx === 4 && bz === 4 ? 'מגדל לוס אנטוס' : undefined });
        // low podium shops on the south edge
        B.push({ x: cx, z: oz + 84, w: 60, d: 10, h: 7, style: 'concrete', color: 0xd8d2c6, face: 's', storefront: true, sign: rng.pick(SHOP_NAMES) });
        for (let k = 0; k < 6; k++) PR.push({ kind: 'tree', x: ox + 16 + k * 13.6, z: oz + 16, s: rng.float(0.9, 1.2) });
        for (let k = 0; k < 3; k++) PR.push({ kind: 'bench', x: ox + 23 + k * 27, z: oz + 18.5, rot: 0 });
      }
      break;
    }
    case 'S': { // city hall plaza
      blk.ground = 'plaza';
      B.push({ x: cx, z: oz + 22, w: 46, d: 18, h: 22, style: 'concrete', color: 0xe9e1cf, face: 'n', sign: 'בית העירייה' });
      PR.push({ kind: 'fountain', x: cx, z: cz + 12 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        PR.push({ kind: 'tree', x: cx + Math.cos(a) * 22, z: cz + 12 + Math.sin(a) * 18, s: 1.1 });
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        PR.push({ kind: 'bench', x: cx + Math.cos(a) * 12, z: cz + 12 + Math.sin(a) * 12, rot: -a + Math.PI / 2 });
      }
      break;
    }
    case 'C': {
      perimeterBuildings(rng, ox, oz, { depth: 20, minFront: 14, maxFront: 24, minH: 8, maxH: 22, styles: ['concrete', 'brick', 'plaster', 'office'], colors: [...PASTELS, ...BRICK], storefront: true }, B);
      blk.ground = 'asphalt';
      parkingGrid(ox + 34, oz + 38, 10, 3, 0);
      break;
    }
    case 'B': {
      // beachfront: cafes facing promenade (east) + apartments
      perimeterBuildings(rng, ox, oz, { depth: 18, minFront: 16, maxFront: 26, minH: 7, maxH: 26, styles: ['plaster', 'concrete'], colors: PASTELS, storefront: true, gapChance: 0.3 }, B);
      blk.ground = 'asphalt';
      parkingGrid(ox + 34, oz + 36, 10, 3, 0);
      for (const b of B) if (b.face === 'e' && b.storefront) {
        b.sign = rng.pick(['קפה גלים', 'מסעדת הנמל', 'בורגר חוף', 'סושי גל', 'בית קפה החוף']);
      }
      break;
    }
    case 'A': {
      perimeterBuildings(rng, ox, oz, { depth: 18, minFront: 20, maxFront: 30, minH: 12, maxH: 30, styles: ['plaster', 'concrete', 'brick'], colors: PASTELS, storefront: rng.chance(0.3), gapChance: 0.5 }, B);
      blk.ground = 'grass';
      for (let k = 0; k < 8; k++) PR.push({ kind: 'tree', x: ox + rng.float(36, 64), z: oz + rng.float(36, 64), s: rng.float(0.8, 1.3) });
      PR.push({ kind: 'bench', x: cx, z: cz, rot: rng.float(0, 3) });
      break;
    }
    case 'H': {
      blk.ground = 'grass';
      // two rows of houses facing north and south roads + side houses
      const lot = 19.5;
      for (const row of [{ face: 'n', z: oz + 26 }, { face: 's', z: oz + 74 }]) {
        for (let i = 0; i < 4; i++) {
          const x = ox + 11 + lot / 2 + i * lot;
          const w = rng.float(10, 13), d = rng.float(9, 12), h = rng.float(3.2, 6.6);
          B.push({ x, z: row.z, w, d, h, style: 'plaster', color: rng.pick(PASTELS), face: row.face, house: true, roofColor: rng.pick(ROOF_COLORS) });
          const ty = row.face === 'n' ? -12 : 12;
          if (rng.chance(0.8)) PR.push({ kind: 'tree', x: x + rng.float(-6, 6), z: row.z + ty * 0.85, s: rng.float(0.7, 1.1) });
          if (rng.chance(0.6)) PR.push({ kind: 'tree', x: x + rng.float(-6, 6), z: row.z - ty * 0.85, s: rng.float(0.8, 1.2) });
          blk.parking.push({ x: x + w / 2 + 2.2, z: row.z + (row.face === 'n' ? -7 : 7), rot: 0, driveway: true });
        }
      }
      break;
    }
    case 'I': {
      blk.ground = 'asphalt';
      const two = rng.chance(0.5);
      if (two) {
        B.push({ x: ox + 32, z: cz, w: 38, d: 64, h: rng.float(10, 14), style: 'industrial', color: rng.pick([0x8f9aa1, 0xa7a091, 0x7f8c8d]), face: 'w', sign: 'מחסני הנמל' });
        B.push({ x: ox + 74, z: oz + 34, w: 26, d: 40, h: rng.float(8, 12), style: 'industrial', color: rng.pick([0x9aa5ab, 0xb0a897]), face: 'e' });
      } else {
        B.push({ x: cx, z: oz + 34, w: 70, d: 36, h: rng.float(11, 16), style: 'industrial', color: rng.pick([0x8f9aa1, 0xa7a091]), face: 'n' });
      }
      PR.push({ kind: 'chimney', x: ox + rng.float(20, 80), z: oz + rng.float(70, 84), h: rng.float(22, 34) });
      for (let k = 0; k < 6; k++) {
        PR.push({ kind: 'container', x: ox + 55 + (k % 3) * 9.5, z: oz + 72 + Math.floor(k / 3) * 3.2, rot: 0, color: rng.pick([0xc0392b, 0x2471a3, 0x1e8449, 0xd68910, 0x7d3c98]) });
      }
      parkingGrid(ox + 16, oz + 76, 8, 1, 0);
      break;
    }
    case 'P': {
      blk.ground = 'grass';
      blk.paths.push({ x: cx, z: cz, w: 4, d: 78 }, { x: cx, z: cz, w: 78, d: 4 });
      const hasPond = rng.chance(0.6);
      if (hasPond) PR.push({ kind: 'pond', x: ox + 70, z: oz + 30, r: 11 });
      let tries = 0, placed = 0;
      while (placed < 34 && tries < 300) {
        tries++;
        const x = ox + rng.float(14, 86), z = oz + rng.float(14, 86);
        if (Math.abs(x - cx) < 5 || Math.abs(z - cz) < 5) continue;
        if (hasPond && Math.hypot(x - (ox + 70), z - (oz + 30)) < 15) continue;
        PR.push({ kind: 'tree', x, z, s: rng.float(0.8, 1.5) });
        placed++;
      }
      for (let k = 0; k < 4; k++) {
        PR.push({ kind: 'bench', x: cx + 4.2, z: oz + 20 + k * 20 + (k > 1 ? 4 : -4), rot: -Math.PI / 2 });
        PR.push({ kind: 'bench', x: ox + 20 + k * 20 + (k > 1 ? 4 : -4), z: cz - 4.2, rot: 0 });
      }
      break;
    }
    case 'G': {
      blk.ground = 'asphalt';
      PR.push({ kind: 'canopy', x: ox + 35, z: oz + 30, w: 22, d: 14 });
      for (let k = 0; k < 3; k++) PR.push({ kind: 'pump', x: ox + 28 + k * 7, z: oz + 30 });
      B.push({ x: ox + 70, z: oz + 26, w: 18, d: 12, h: 4.5, style: 'concrete', color: 0xf1f1f1, face: 'n', storefront: true, sign: 'דלק+' });
      B.push({ x: cx, z: oz + 78, w: 70, d: 18, h: rng.float(9, 15), style: 'plaster', color: rng.pick(PASTELS), face: 's', storefront: true, sign: rng.pick(SHOP_NAMES) });
      parkingGrid(ox + 18, oz + 52, 18, 1, 0);
      break;
    }
    case 'M': {
      blk.ground = 'asphalt';
      B.push({ x: ox + 32, z: oz + 30, w: 36, d: 26, h: 8, style: 'industrial', color: 0x6d7b84, face: 'n', garage: true, sign: 'מוסך לוס אנטוס' });
      B.push({ x: ox + 75, z: cz, w: 22, d: 60, h: rng.float(10, 18), style: 'brick', color: rng.pick(BRICK), face: 'e', storefront: true, sign: rng.pick(SHOP_NAMES) });
      parkingGrid(ox + 16, oz + 60, 12, 3, 0);
      break;
    }
    case 'L': { // shopping mall + surface parking
      blk.ground = 'asphalt';
      B.push({ x: cx, z: oz + 32, w: 72, d: 38, h: 14, style: 'glass', color: 0xd7dee4, face: 'n', mall: true, sign: 'קניון העיר' });
      parkingGrid(ox + 16, oz + 62, 20, 3, 0);
      for (let k = 0; k < 6; k++) PR.push({ kind: 'tree', x: ox + 15 + k * 14, z: oz + 56, s: 0.9 });
      break;
    }
    case 'K': { // multi-storey parking garage (drivable ramps)
      blk.ground = 'asphalt';
      blk.garage = { x: cx, z: oz + 56, w: 64, d: 44, levels: 4, levelH: 3.15 };
      B.push({ x: ox + 30, z: oz + 18, w: 30, d: 12, h: 9, style: 'concrete', color: rng.pick(PASTELS), face: 'n', storefront: true, sign: rng.pick(SHOP_NAMES) });
      break;
    }
    case 'V': { // the player's villa
      blk.ground = 'grass';
      const V = VILLA;
      B.push({ x: V.x, z: V.z, w: V.w, d: V.d, h: V.h, style: 'plaster', color: 0xf6f2ea, face: 'n', villa: true, sign: 'הבית שלי' });
      blk.paths.push({ x: V.x, z: oz + 17, w: 5, d: 14 }, { x: V.x, z: oz + 64, w: 30, d: 20 }, { x: ox + 24, z: oz + 17, w: 7, d: 12 }, { x: ox + 76, z: oz + 17, w: 7, d: 12 });
      for (const P0 of POOLS) PR.push({ kind: 'pool', x: P0.x, z: P0.z, w: P0.w, d: P0.d });
      for (let k = 0; k < 4; k++) PR.push({ kind: 'lounger', x: V.x - 9 + k * 6, z: oz + 72.5, rot: Math.PI });
      PR.push({ kind: 'parasol', x: V.x - 6, z: oz + 73.5 }, { kind: 'parasol', x: V.x + 6, z: oz + 73.5 });
      // palm-like trees around the garden + a hedge wall around the plot (gaps for the gate and driveways)
      for (let k = 0; k < 7; k++) PR.push({ kind: 'tree', x: ox + 16 + k * 11.3, z: oz + 84, s: 1.1 });
      for (const zz of [42, 56, 70]) { PR.push({ kind: 'tree', x: ox + 15, z: oz + zz, s: 1.2 }); PR.push({ kind: 'tree', x: ox + 85, z: oz + zz, s: 1.2 }); }
      const hedge = (x0, z0, x1, z1) => PR.push({ kind: 'hedge', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.max(0.8, x1 - x0), d: Math.max(0.8, z1 - z0) });
      hedge(ox + 11, oz + 11, ox + 19, oz + 11.8); hedge(ox + 29, oz + 11, ox + 47, oz + 11.8); hedge(ox + 53, oz + 11, ox + 71, oz + 11.8); hedge(ox + 81, oz + 11, ox + 89, oz + 11.8);
      hedge(ox + 11, oz + 88.2, ox + 89, oz + 89); hedge(ox + 11, oz + 11, ox + 11.8, oz + 89); hedge(ox + 88.2, oz + 11, ox + 89, oz + 89);
      blk.parking.push({ x: ox + 24, z: oz + 18, rot: Math.PI, type: 'luxury', fixed: true, mine: true }, { x: ox + 76, z: oz + 18, rot: Math.PI, type: 'sports', fixed: true, mine: true });
      break;
    }
    case 'U': { // luna park: the Ferris wheel and the roller coaster are animated objects (js/world/lunapark.js)
      blk.ground = 'plaza';
      blk.paths.push({ x: cx, z: cz, w: 6, d: 78 });
      for (let k = 0; k < 8; k++) PR.push({ kind: 'tree', x: ox + 14 + (k % 2) * 72, z: oz + 16 + Math.floor(k / 2) * 22, s: 0.9 });
      for (let k = 0; k < 4; k++) PR.push({ kind: 'bench', x: cx + 4.5, z: oz + 26 + k * 14, rot: -Math.PI / 2 });
      PR.push({ kind: 'parasol', x: cx - 6, z: oz + 18 }, { kind: 'parasol', x: cx + 7, z: oz + 82 });
      B.push({ x: cx - 6, z: oz + 14, w: 6, d: 4, h: 3.2, style: 'plaster', color: 0xf4d03f, face: 'n', storefront: true, sign: 'גלידת שקיעה' });
      break;
    }
    case 'J': { // Haussmann block: cream limestone, 6 floors, shops and cafés at street level, mansard roofs
      blk.ground = 'plaza';
      const FR = ['בולנז׳רי', 'קפה דה לה פלאס', 'פטיסרי', 'ביסטרו', 'בוטיק', 'קפה דה לה פלאס', 'ביסטרו'];
      perimeterBuildings(rng, ox, oz, { depth: 18, minFront: 14, maxFront: 22, minH: 17, maxH: 21, styles: ['plaster'], colors: [0xeadfc6, 0xe6d6b8, 0xf0e6d0, 0xe2d3b5], storefront: true }, B);
      for (const b of B) { b.french = true; if (b.storefront) b.sign = rng.pick(FR); }
      for (let k = 0; k < 6; k++) PR.push({ kind: 'tree', x: ox + rng.float(36, 64), z: oz + rng.float(36, 64), s: rng.float(0.9, 1.2) });
      // café terraces on the pavement in front of cafés and bistros
      for (const b of B) if (b.storefront && /קפה|ביסטרו/.test(b.sign)) {
        const [fx, fz] = faceVector(b.face), half = (fx !== 0 ? b.w : b.d) / 2, rx = -fz, rz = fx;
        for (let k = -1; k <= 1; k++) PR.push({ kind: 'cafeTable', x: b.x + fx * (half + 2.2) + rx * k * 2.2, z: b.z + fz * (half + 2.2) + rz * k * 2.2 });
      }
      break;
    }
    case 'E': { // the town square with the iron tower
      blk.ground = 'plaza';
      PR.push({ kind: 'ironTower', x: cx, z: cz });
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; PR.push({ kind: 'tree', x: cx + Math.cos(a) * 34, z: cz + Math.sin(a) * 34, s: 1.1 }); }
      for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; PR.push({ kind: 'bench', x: cx + Math.cos(a) * 26, z: cz + Math.sin(a) * 26, rot: -a + Math.PI / 2 }); }
      for (let k = 0; k < 4; k++) PR.push({ kind: 'cafeTable', x: cx - 30 + k * 3, z: oz + 14 });
      break;
    }
    case 'p': { // police station: HQ building, parked patrol cars, flag, barriers
      blk.ground = 'plaza';
      B.push({ x: cx, z: oz + 30, w: 44, d: 22, h: 12, style: 'concrete', color: 0xd9dde2, face: 'n', sign: 'תחנת משטרה', interior: 'hall', police: true });
      for (let k = 0; k < 6; k++) blk.parking.push({ x: ox + 22 + k * 5.5, z: oz + 62, rot: 0, type: 'police', fixed: true });
      PR.push({ kind: 'flagpole', x: cx + 26, z: oz + 16 });
      for (let k = 0; k < 4; k++) PR.push({ kind: 'tree', x: ox + 16 + k * 22, z: oz + 84, s: 0.9 });
      break;
    }
    case 'm': { // hospital: tall glass building, helipad and benches
      blk.ground = 'plaza';
      B.push({ x: cx, z: oz + 34, w: 56, d: 30, h: 26, style: 'glass', color: 0xf2f4f6, face: 'n', sign: 'בית חולים', interior: 'hall', hospital: true });
      PR.push({ kind: 'helipad', x: ox + 78, z: oz + 76 });
      for (let k = 0; k < 6; k++) PR.push({ kind: 'tree', x: ox + 14 + k * 9, z: oz + 76, s: 0.9 });
      for (let k = 0; k < 3; k++) PR.push({ kind: 'bench', x: ox + 24 + k * 14, z: oz + 14, rot: Math.PI });
      break;
    }
    case 'T': {
      blk.ground = 'plaza';
      B.push({ x: cx, z: oz + 70, w: 64, d: 26, h: 16, style: 'glass', color: 0xc9d3db, face: 's', station: true, sign: 'תחנת רכבת מרכזית' });
      parkingGrid(ox + 18, oz + 20, 19, 2, 0);
      for (let k = 0; k < 5; k++) PR.push({ kind: 'tree', x: ox + 16 + k * 17, z: oz + 50, s: 1 });
      for (let k = 0; k < 3; k++) PR.push({ kind: 'bench', x: ox + 24 + k * 26, z: oz + 53, rot: 0 });
      break;
    }
  }

  // bus-stop style benches + trash bins along sidewalks of non-park blocks
  if (type !== 'P' && type !== 'H' && type !== 'V' && type !== 'U' && type !== 'E') {
    if (rng.chance(0.5)) PR.push({ kind: 'bench', x: cx + rng.float(-25, 25), z: oz + 9, rot: Math.PI });
    PR.push({ kind: 'bin', x: ox + 8.4, z: oz + 32 });
    // street furniture along the sidewalks: trees in grates, a fire hydrant, parking meters, a utility cabinet,
    // newspaper boxes
    for (const z of [oz + 22, oz + 52, oz + 80]) PR.push({ kind: 'streettree', x: ox + 9.8, z, s: rng.float(0.75, 0.95) });
    for (const x of [ox + 40, ox + 72]) PR.push({ kind: 'streettree', x, z: oz + 9.8, s: rng.float(0.75, 0.95) });
    PR.push({ kind: 'hydrant', x: ox + 7.7, z: oz + 44 });
    for (const z of [oz + 60, oz + 67]) PR.push({ kind: 'meter', x: ox + 7.5, z });
    if (rng.chance(0.6)) PR.push({ kind: 'utility', x: ox + 10.3, z: oz + 88 });
    if (rng.chance(0.5)) PR.push({ kind: 'newsbox', x: ox + 55, z: oz + 7.8, c: rng.pick([0x1f4d8a, 0xc0392b, 0xf1c40f]) });
  }

  // a bank in this block: clear its footprint and put the bank there (the rest of the block stays as it was)
  const bank = BANKS.find((k) => k.key === bx + ',' + bz);
  if (bank) {
    const pad = 3, x0 = bank.x - bank.w / 2 - pad, x1 = bank.x + bank.w / 2 + pad, z0 = bank.z - bank.d / 2 - pad, z1 = bank.z + bank.d / 2 + pad;
    for (let i = B.length - 1; i >= 0; i--) { const q = B[i]; if (q.x + q.w / 2 > x0 && q.x - q.w / 2 < x1 && q.z + q.d / 2 > z0 && q.z - q.d / 2 < z1) B.splice(i, 1); }
    for (let i = PR.length - 1; i >= 0; i--) { const q = PR[i]; if (q.x > x0 - 1 && q.x < x1 + 1 && q.z > z0 - 1 && q.z < z1 + 1) PR.splice(i, 1); }
    B.push({ x: bank.x, z: bank.z, w: bank.w, d: bank.d, h: bank.h, style: bank.wallStyle, color: bank.color, face: 'n', sign: bank.name, bank: { id: bank.id, style: bank.style, loot: bank.loot, name: bank.name } });
    // a little forecourt: lamp-side planters and benches in front of the entrance
    PR.push({ kind: 'bankfront', x: bank.x, z: bank.z - bank.d / 2, w: bank.w, style: bank.style });
  }

  // guaranteed shops near the city centre (+ a few fictional gear stores in other towns)
  const forced = FORCED_SHOPS[bx + ',' + bz] || (type === 'C' && (bx < 0 || bx > 9 || bz < 0 || bz > 19 || bz === 10) && rng.chance(0.08) ? 'חנות נשקים' : null);
  // (the marina is the only other town)
  if (forced) {
    const b = B.filter((q) => q.storefront && q.w >= 9 && q.d >= 9).sort((p, q) => (p.face === 'w' ? -1 : 0) - (q.face === 'w' ? -1 : 0))[0];
    if (b) { b.sign = forced; b.forceShop = true; }
  }
  markInteriors(B, rng);
  for (const b of B) {
    const [fx, fz] = faceVector(b.face);
    const half = (fx !== 0 ? b.w : b.d) / 2;
    b.door = { x: b.x + fx * (half + 0.3), z: b.z + fz * (half + 0.3), face: b.face };
  }
  return blk;
}

// Which buildings can be entered (real interiors are generated from this flag)
export function markInteriors(B, rng) {
  for (const b of B) {
    if (b.bank) b.interior = 'bank';
    else if (b.police || b.hospital) b.interior = 'hall';
    else if (b.sign === 'ספריית העיר') b.interior = 'library';
    else if (b.villa) b.interior = 'villa';
    else if (b.forceShop) b.interior = 'shop';
    else if (b.mall) b.interior = 'mall';
    else if (b.garage) b.interior = 'workshop';
    else if (b.station || b.airport || b.sign === 'בית העירייה') b.interior = 'hall';
    else if (b.house) { if (rng.chance(0.7)) b.interior = 'house'; }
    else if (b.tower) b.interior = 'tower';
    else if (!b.storefront && ['plaster', 'concrete', 'brick', 'office', 'glass'].includes(b.style) && b.h >= 9 && b.w >= 12 && b.d >= 12) b.interior = 'apartment';
    else if (b.storefront && b.sign && !b.tower && b.w >= 8 && b.d >= 8 && rng.chance(0.6)) b.interior = 'shop';
  }
}

export { faceVector };
