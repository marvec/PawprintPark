// The people and buildings mockup's showcase (milestone 7): a flat piece of land with the entrance gate, promenades,
// and every new piece of the zoo beside a path, grouped into sections the page can fly to. Pure data, so
// tests/peopleMockup.test.js checks that nothing overlaps and everything faces a path.
//
// Coordinates are tiles (TILE = 2 m). A piece's `x`, `z` is its centre; `yaw` turns its front (+z when 0) towards
// its path. Facilities and landmarks are also the game's placements (`PLACEMENTS`, footprints from `FOOTPRINTS`), so
// the world scene's lamps keep clear of them; the smaller pieces' tiles are `reservedTiles()`.

import { createRng } from '../../core/rng.js';
import { FOOTPRINTS, MAP_SIZE, PLOT_SIZE, PLOTS_ACROSS } from '../../data/world.js';
import { SEASONAL } from '../../scene/world/facilities.js';
import { AWARDS, LANDMARKS } from '../../scene/world/landmarks.js';
import { AGES, STAFF_ROLES } from '../../scene/world/people-looks.js';
import { EMOTIONS } from '../../scene/world/emotions.js';

export const SECTIONS = /** @type {const} */ ([
  'overview', 'entrance', 'trophies', 'wall', 'visitors', 'emotions', 'holidays', 'staff', 'poses', 'crowd',
  'food', 'facilities', 'fun', 'decorations', 'landmarks', 'halloween', 'christmas', 'litter',
]);

/** Paths, as rectangles of tiles (end-exclusive). */
export const PATHS = [
  { x0: 116, z0: 196, x1: 118, z1: 226 }, // the avenue from the gate
  { x0: 32, z0: 196, x1: 200, z1: 198 }, // the main promenade
  { x0: 32, z0: 182, x1: 200, z1: 184 }, // the north promenade
  { x0: 32, z0: 168, x1: 200, z1: 170 }, // the landmark walk
  { x0: 32, z0: 168, x1: 34, z1: 198 }, // west and east links
  { x0: 198, z0: 168, x1: 200, z1: 198 },
  { x0: 116, z0: 184, x1: 118, z1: 196 }, // the middle link
  { x0: 124, z0: 200, x1: 156, z1: 225 }, // the people plaza
  { x0: 118, z0: 210, x1: 124, z1: 212 }, // its link to the avenue
];

/** The gate: the game's entrance gate placement, facing north into the zoo. */
export const GATE = { id: 1, kind: 'entrance-gate', x: 114, z: 226, rot: 2 };

const sizeOf = (p) => (isPlacement(p) ? FOOTPRINTS[p.id] : SMALL[p.kind] ?? { w: 2, d: 2 });
/** Facilities and landmarks are placements; the rest are the mockup's own. */
const isPlacement = (p) => p.kind === 'facility' || p.kind === 'landmark';
const SMALL = { decoration: { w: 2, d: 2 }, seasonal: { w: 3, d: 2 }, trophy: { w: 1, d: 1 }, shelf: { w: 3, d: 1 }, wall: { w: 6, d: 2 }, litter: { w: 4, d: 2 } };

/** The tiles a piece covers, after its turn. */
export function pieceRect(p) {
  const s = sizeOf(p);
  const odd = Math.round(Math.abs(p.yaw / (Math.PI / 2))) % 2 === 1;
  const [w, d] = odd ? [s.d, s.w] : [s.w, s.d];
  return { x0: p.x - w / 2, z0: p.z - d / 2, x1: p.x + w / 2, z1: p.z + d / 2, w, d };
}

const N = 0; // fronts facing +z (south): north of a path
const S = Math.PI; // facing -z: south of a path

/** Lays pieces out left to right along a path edge: `z` is the path's edge, `side` which side they sit on. */
function row(kind, ids, { x, z, side, gap = 2, section }) {
  const out = [];
  let cx = x;
  for (const id of ids) {
    const s = sizeOf({ kind, id });
    const yaw = side === 'north' ? N : S;
    out.push({ kind, id, x: cx + s.w / 2, z: side === 'north' ? z - s.d / 2 : z + s.d / 2, yaw, section });
    cx += s.w + gap;
  }
  return out;
}

const SMALL_FOOD = ['drinks', 'coffee', 'ice-cream', 'hotdog'];
const BIG = ['restaurant', 'playground', 'carousel', 'show-arena'];

/** Every piece of the showcase. Rows sit north of their path, so their fronts face the camera's first turn. */
export const PIECES = [
  // The entrance: the conservation wall and the trophy shelf west of the avenue, facing it.
  { kind: 'wall', id: 'wall', x: 114, z: 214, yaw: Math.PI / 2, section: 'wall' },
  { kind: 'shelf', id: 'shelf', x: 115, z: 221.5, yaw: Math.PI / 2, section: 'trophies' },
  // Every trophy, bronze to gold, on the grass east of the avenue.
  ...AWARDS.flatMap((award, i) => [0, 1, 2].map((grade) => ({ kind: 'trophy', id: `${award}:${grade}`, x: 119.5 + grade * 1.2, z: 213.5 + i * 1.6, yaw: 0, section: 'trophies' }))),
  // North of the main promenade: food and drink, toilets and the souvenir shop, bins and benches; east of the
  // avenue, the staff quarters, the storehouse and the big ones.
  ...row('facility', [...SMALL_FOOD, 'toilet', 'souvenir'], { x: 70, z: 196, side: 'north', section: 'food' }),
  ...row('facility', ['bin', 'bench', 'bin', 'bench'], { x: 103, z: 196, side: 'north', gap: 1, section: 'facilities' }),
  ...row('facility', ['quarters', 'storehouse'], { x: 124, z: 196, side: 'north', gap: 3, section: 'facilities' }),
  ...row('facility', BIG, { x: 140, z: 196, side: 'north', gap: 3, section: 'fun' }),
  // North of the north promenade: the first nine landmarks, the decorations and the holiday decorations.
  ...row('landmark', LANDMARKS.slice(0, 9), { x: 36, z: 182, side: 'north', gap: 3, section: 'landmarks' }),
  ...row('decoration', ['flowers', 'bush', 'tree', 'planter', 'hedge', 'rock', 'fountain', 'statue-lion', 'statue-elephant', 'bird-bath'], { x: 104, z: 182, side: 'north', gap: 1, section: 'decorations' }),
  ...row('seasonal', [...SEASONAL.halloween], { x: 140, z: 182, side: 'north', gap: 1, section: 'halloween' }),
  ...row('seasonal', [...SEASONAL.christmas], { x: 170, z: 182, side: 'north', gap: 1, section: 'christmas' }),
  // North of the landmark walk: the other nine.
  ...row('landmark', LANDMARKS.slice(9), { x: 36, z: 168, side: 'north', gap: 3, section: 'landmarks' }),
  // Litter on the promenade (it lies on the path itself).
  { kind: 'litter', id: 'litter', x: 98, z: 197, yaw: 0, section: 'litter' },
];

/** A piece's turn as a placement's rotation: 0 faces +z, 1 +x, 2 −z, 3 −x. */
const rotOf = (yaw) => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;

/**
 * The game's placements on the showcase: the gate, then every facility and landmark piece (its footprint's lowest
 * corner and rotation). `piece` points back at the piece.
 */
export const PLACEMENTS = [
  GATE,
  ...PIECES.filter(isPlacement).map((p, i) => {
    const r = pieceRect(p);
    return { id: 2 + i, kind: p.id, x: r.x0, z: r.z0, rot: rotOf(p.yaw), piece: p };
  }),
];

/** The tiles under the pieces that aren't placements (trophies, the wall, decorations…) and the plaza's benches, as map indices. */
export function reservedTiles() {
  const out = [];
  for (const p of PIECES) {
    if (isPlacement(p) || p.kind === 'litter') continue;
    const r = pieceRect(p);
    for (let z = Math.floor(r.z0); z < Math.ceil(r.z1); z++) for (let x = Math.floor(r.x0); x < Math.ceil(r.x1); x++) out.push(z * MAP_SIZE + x);
  }
  // The plaza's benches stand on the paving.
  for (const b of BENCHES) out.push(Math.floor(b.z) * MAP_SIZE + Math.floor(b.x));
  return out;
}

// ---- People --------------------------------------------------------------------------------------------------------

/** Holiday rows hold this many visitors. */
const HOLIDAY_ROW = 14;

/**
 * Everyone standing in the people plaza, in rows. Each entry: who (`visitor` with a seed and maybe an age, a holiday;
 * or a `role`), where (tiles), pose, the emotion over their head, and the section.
 */
export function plazaPeople() {
  const out = [];
  const rowAt = (z, list, { x0 = 126, dx = 0.65, section, ...rest }) =>
    list.forEach((p, i) => out.push({ x: x0 + i * dx, z, pose: 'idle', section, ...rest, ...p }));
  // Ages: four of each.
  rowAt(202.5, AGES.flatMap((age, a) => [0, 1, 2, 3].map((i) => ({ who: 'visitor', seed: 100 + a * 10 + i, age }))), { section: 'visitors', dx: 0.75 });
  // Variety: 30 seeded visitors.
  rowAt(205.5, Array.from({ length: 30 }, (_, i) => ({ who: 'visitor', seed: 500 + i })), { section: 'visitors', dx: 0.85 });
  // Emotions: one visitor per emotion, the wowed one cheering.
  rowAt(209, EMOTIONS.map((emotion, i) => ({ who: 'visitor', seed: 700 + i, age: i % 3 === 0 ? 'kid' : 'adult', emotion, pose: emotion === 'wowed' ? 'cheer' : emotion === 'tired' ? 'sit' : 'idle' })), { section: 'emotions', dx: 1.6, x0: 127 });
  // Holidays.
  rowAt(212.5, Array.from({ length: HOLIDAY_ROW }, (_, i) => ({ who: 'visitor', seed: 900 + i, holiday: 'halloween' })), { section: 'holidays', dx: 0.95 });
  rowAt(215.5, Array.from({ length: HOLIDAY_ROW }, (_, i) => ({ who: 'visitor', seed: 950 + i, holiday: 'christmas' })), { section: 'holidays', dx: 0.95 });
  // Staff: two of each role, one at work; then the inspector.
  rowAt(219, [...STAFF_ROLES.flatMap((role, r) => [0, 1].map((i) => ({ who: 'staff', role, seed: 40 + r * 2 + i, pose: i ? 'work' : 'idle' }))), { who: 'staff', role: 'inspector', seed: 77 }, { who: 'staff', role: 'inspector', seed: 78, pose: 'work' }], { section: 'staff', dx: 1.3, x0: 127 });
  // Poses: walkers pace the plaza's south edge; others idle and sit on the benches.
  rowAt(223, [0, 1, 2, 3, 4, 5].map((i) => ({ who: 'visitor', seed: 1200 + i, pose: 'walk', walk: { from: 126, to: 138, speed: 1.1 + i * 0.07, offset: i * 0.3 } })), { section: 'poses', dx: 0 });
  rowAt(223, [0, 1, 2].map((i) => ({ who: 'visitor', seed: 1300 + i })), { section: 'poses', dx: 0.9, x0: 141 });
  BENCHES.forEach((b, bi) => [-0.22, 0.22].forEach((dx, i) => out.push({ who: 'visitor', seed: 1400 + bi * 2 + i, x: b.x + dx, z: b.z + 0.05, yaw: Math.PI, pose: 'sit', section: 'poses' })));
  return out;
}

/** Benches on the plaza for the sitters (facing north, -z). */
export const BENCHES = [{ x: 147, z: 223.6 }, { x: 150, z: 223.6 }];

// ---- The crowd -----------------------------------------------------------------------------------------------------

/** The loop crowd walkers follow: along the main promenade and up and down the avenue, in tiles. */
const LOOP = [[84, 197.45], [150, 197.45], [150, 196.5], [84, 196.5]];
const AVENUE = [[116.4, 225], [116.4, 197.5], [117.6, 197.5], [117.6, 225]];

/**
 * The crowd: `count` walkers, each with a seeded look, a route (a closed polyline in tiles), a start along it, a speed
 * and sometimes an emotion. Pure: the page moves them along their routes.
 */
export function crowdWalkers(count, seed = 31) {
  const rng = createRng(seed);
  return Array.from({ length: count }, (_, i) => {
    const onAvenue = rng.next() < 0.3;
    // Out on one side of the path, back on the other, each walker in a lane of their own.
    const lane = rng.range(-0.22, 0.22);
    const route = (onAvenue ? AVENUE : LOOP).map(([x, z]) => (onAvenue ? [x + lane, z] : [x, z + lane]));
    const emotion = rng.next() < 0.18 ? EMOTIONS[rng.int(0, EMOTIONS.length - 1)] : null;
    return { seed: 2000 + i, route, start: rng.next(), speed: rng.range(0.55, 0.85), emotion };
  });
}

/** A point `d` tiles along a closed polyline, and the direction there. */
export function alongRoute(route, d) {
  const segs = route.map((a, i) => {
    const b = route[(i + 1) % route.length];
    return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const total = segs.reduce((s, x) => s + x.len, 0);
  let t = ((d % total) + total) % total;
  for (const s of segs) {
    if (t <= s.len) {
      const k = s.len ? t / s.len : 0;
      return { x: s.a[0] + (s.b[0] - s.a[0]) * k, z: s.a[1] + (s.b[1] - s.a[1]) * k, yaw: Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]), total };
    }
    t -= s.len;
  }
  return { x: route[0][0], z: route[0][1], yaw: 0, total };
}

// ---- The land ------------------------------------------------------------------------------------------------------

/** A flat map with trees around the showcase, so the land reads as the world's. */
export function showcaseMap() {
  const size = MAP_SIZE;
  const heights = new Float32Array((size + 1) * (size + 1));
  const rng = createRng(7);
  const trees = [];
  const blocked = (x, z) => x > 26 && x < 206 && z > 152 && z < 232;
  for (let i = 0; i < 1400; i++) {
    const x = rng.range(4, size - 4);
    const z = rng.range(90, size - 2);
    if (!blocked(x, z)) trees.push({ x, z, scale: rng.range(0.8, 1.4), seed: rng.int(0, 1e6) });
  }
  return {
    seed: 0,
    size,
    heights,
    water: new Uint8Array(size * size),
    waterBody: { kind: 'lake', points: [], width: 0 },
    trees,
    rocks: [],
    start: { x0: 96, z0: 192, x1: 144, z1: 240 },
  };
}

/** The plots shown unlocked: the rows of plots the showcase covers. */
export function showcasePlots() {
  const out = [];
  for (let pz = 5; pz < PLOTS_ACROSS; pz++) for (let px = 1; px < PLOTS_ACROSS - 1; px++) out.push(pz * PLOTS_ACROSS + px);
  return out;
}

/** The path tiles, as the world scene wants them. */
export function pathTiles() {
  const path = new Uint8Array(MAP_SIZE * MAP_SIZE);
  for (const r of PATHS) for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) path[z * MAP_SIZE + x] = 1;
  return path;
}

export const SHOWCASE_PLOT_SIZE = PLOT_SIZE;
