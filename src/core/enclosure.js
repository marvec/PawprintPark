// An enclosure's layout and care state (PRD §5), in tiles: where its equipment stands, where poop piles lie, where
// the keeper's gate is, and the care numbers (cleanliness, water, fence) the simulation changes. The scene draws the
// same positions (it multiplies by the tile size), so the keeper walks to the feeder that is drawn.
//
// Local coordinates follow the scene's placement frame: x across the front, z toward the front (+z is the viewing
// side, where the gate is), both from the footprint's centre.

import { BIOMES } from '../data/world.js';
import { EQUIPMENT_SLOTS, WATER_BIOMES } from '../data/animals.js';
import { doorTile, footprintRect } from './paths.js';
import { createRng, hashString } from './rng.js';

/**
 * @typedef {{ cleanliness: number, poop: number[], feeder: Record<string, number>, fedAt: number | null,
 *   water: number, waterQuality: number, fence: number, broken: boolean, nextPile: number, kit: number,
 *   vandal: number | null }} EnclosureCare
 *   - `poop`: the piles on the ground, each a serial number (its spot comes from the serial, `poopSpot`);
 *   - `feeder`: portions in the feeders by food; `fedAt`: the minute the oldest food in them went in (null if empty);
 *   - `water` 0–100 full; `waterQuality`, `cleanliness` and `fence` (condition) 0–100; `broken`: the fence has a gap;
 *   - `kit`: the equipment's condition 0–100 (0 broken); `vandal`: the minute of the last vandalism, or null.
 */

/** A clean, empty enclosure's care: empty feeders and water points, a new fence. */
export function newCare() {
  return { cleanliness: 100, poop: [], feeder: {}, fedAt: null, water: 0, waterQuality: 100, fence: 100, broken: false, nextPile: 1, kit: 100, vandal: null };
}

/** Equipment that wears (PRD §9): anything beyond the feeders and water points every enclosure has. */
export const wearsKit = (s, p) => kitOf(s, p).some((e) => e !== 'feeder' && e !== 'water');

/** What every new enclosure comes with (PRD §5: a feeder and a water point). */
export const STARTING_EQUIPMENT = ['feeder', 'water'];

/** The placement's frame in tiles: centre, turn, local width and depth, and local → map tile coordinates. */
export function frameOf(p) {
  const r = footprintRect(p);
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const theta = (p.rot * Math.PI) / 2;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const odd = p.rot % 2 === 1;
  return {
    cx,
    cz,
    theta,
    w: odd ? r.d : r.w,
    d: odd ? r.w : r.d,
    rect: r,
    toMap: (lx, lz) => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos],
    toLocal: (x, z) => {
      const dx = x - cx;
      const dz = z - cz;
      return [dx * cos - dz * sin, dx * sin + dz * cos];
    },
  };
}

export const isHouse = (p) => !!BIOMES.find((b) => b.id === p.biome)?.house;
/** Whether the enclosure has water of its own (a pool or pond), from its biome or a pool. */
export const biomePool = (p) => WATER_BIOMES.includes(p.biome) && !isHouse(p);
export const hasPool = (p) => biomePool(p) || (p.equipment ?? []).includes('pool');

/** The biome's own pool or pond, in local tiles (as the scene draws it), or null. */
export function poolOf(p) {
  if (!biomePool(p)) return null;
  const { w, d } = frameOf(p);
  const k = p.biome === 'aviary' ? 0.12 : p.biome === 'wetland' ? 0.28 : 0.24;
  return { lx: w * 0.12, lz: -d * 0.08, r: Math.min(w, d) * k };
}

/** How many pieces of equipment fit. */
export const equipmentSlots = (p) => EQUIPMENT_SLOTS[p.size] ?? 4;

/**
 * Where each piece of equipment stands, in local tiles, in the order of `p.equipment`. The first feeder and water
 * point stand in the back corners; a feeding chute on the back fence; everything else in a grid of free spots, back
 * to front.
 * @returns {{ id: string, i: number, lx: number, lz: number }[]}
 */
export function equipmentLayout(p) {
  const { w, d } = frameOf(p);
  const grid = [
    [0, -d * 0.28],
    [-w * 0.3, d * 0.02],
    [w * 0.3, d * 0.02],
    [-w * 0.3, d * 0.3],
    [w * 0.3, d * 0.3],
    [0, d * 0.05],
    [-w * 0.3, -d * 0.28],
    [w * 0.3, -d * 0.28],
  ];
  const fixed = { feeder: [-w / 2 + 1, -d / 2 + 0.75], water: [w / 2 - 1, -d / 2 + 0.75], chute: [w * 0.32, -d / 2 + 0.08] };
  const used = new Set();
  let next = 0;
  return (p.equipment ?? STARTING_EQUIPMENT).map((id, i) => {
    let at = fixed[id];
    if (at && !used.has(id)) used.add(id);
    else at = grid[next++ % grid.length];
    return { id, i, lx: at[0], lz: at[1] };
  });
}

/** Where a poop pile lies, in local tiles: anywhere on the ground, but not in the pool. */
export function poopSpot(p, serial) {
  const { w, d } = frameOf(p);
  const rng = createRng(hashString(`poop:${p.id}:${serial}`));
  const pool = poolOf(p);
  let lx = 0;
  let lz = 0;
  for (let i = 0; i < 8; i++) {
    lx = rng.range(-w / 2 + 0.6, w / 2 - 0.6);
    lz = rng.range(-d / 2 + 0.6, d / 2 - 0.6);
    if (!pool || Math.hypot(lx - pool.lx, lz - pool.lz) > pool.r + 0.3) break;
  }
  return { lx, lz };
}

/** The keeper's gate: the tile just inside the front fence, in line with the door (map tiles). */
export function gateTile(p) {
  const door = doorTile(p);
  const [dx, dz] = [[0, -1], [-1, 0], [0, 1], [1, 0]][p.rot];
  return { x: door.x + dx, z: door.z + dz };
}

/** Whether a map point (tiles) lies inside a placement's footprint. */
export function inside(p, x, z, margin = 0) {
  const r = footprintRect(p);
  return x >= r.x0 + margin && x < r.x1 - margin && z >= r.z0 + margin && z < r.z1 - margin;
}

/** The enclosure the point (tiles) is in (the joined enclosure's head for a joined part), or null. */
export const enclosureAt = (state, x, z) => headOf(state, state.placements.find((p) => p.kind === 'enclosure' && inside(p, x, z)) ?? null);

/** The fence's look: new, worn or broken (the approved wear states). */
export const wearOf = (care, wornBelow = 50) => (care.broken ? 'broken' : care.fence < wornBelow ? 'worn' : 'new');

/** The tiles of ground inside (the footprint's area). */
export const areaOf = (p) => {
  const r = footprintRect(p);
  return r.w * r.d;
};

// ---- Joined enclosures (PRD §5) -------------------------------------------------------------------------------
//
// Two or more enclosures of the same biome that share a side can be joined into one. Each part keeps its own
// placement (footprint, door, path) and its own equipment (where each piece stands); the save only adds `joined`
// (the head's id) to every part but the first. The head holds what the parts share: the care, the name and the
// habitat level, and its id is the enclosure's id for the animals, the alerts and the chores.

/** The shortest shared side (tiles) two enclosures need to be joined. */
export const JOIN_MIN_SIDE = 4;

const listOf = (s) => (Array.isArray(s) ? s : s.placements);

/** The joined enclosure's head for one of its parts; any other placement is its own head. */
export function headOf(s, p) {
  if (!p || p.joined == null) return p;
  return listOf(s).find((q) => q.id === p.joined) ?? p;
}

/** The parts of the enclosure `p` belongs to, the head first and then by id; [p] when it isn't joined. */
export function partsOf(s, p) {
  const head = headOf(s, p);
  if (!head) return [];
  const members = listOf(s).filter((q) => q.joined === head.id && q !== head);
  return [head, ...members.sort((a, b) => a.id - b.id)];
}

/** Whether a placement is part of a joined enclosure. */
export const isJoined = (s, p) => !!p && (p.joined != null || listOf(s).some((q) => q.joined === p.id));

/** The equipment of the whole enclosure, part by part. */
export const kitOf = (s, p) => partsOf(s, p).flatMap((q) => q.equipment ?? []);
/** Its ground in tiles: the parts' areas added up. */
export const groundOf = (s, p) => partsOf(s, p).reduce((n, q) => n + areaOf(q), 0);
/** Its equipment places: the parts' places added up. */
export const slotsOf = (s, p) => partsOf(s, p).reduce((n, q) => n + equipmentSlots(q), 0);
/** Whether it has water of its own (a biome pool or pond in any part, or a pool bought for it). */
export const poolIn = (s, p) => partsOf(s, p).some(hasPool);

/**
 * The side two footprints share, in map tiles: the line `x = at` (axis 'x') or `z = at` (axis 'z'), from `from` to
 * `to` along it. Null when they don't touch along a side (a corner isn't a side).
 * @returns {null | { axis: 'x' | 'z', at: number, from: number, to: number, length: number }}
 */
export function sharedSide(a, b) {
  const ra = footprintRect(a);
  const rb = footprintRect(b);
  const touch = (axis, at, lo0, hi0, lo1, hi1) => {
    const from = Math.max(lo0, lo1);
    const to = Math.min(hi0, hi1);
    return to > from ? { axis, at, from, to, length: to - from } : null;
  };
  if (ra.x1 === rb.x0 || rb.x1 === ra.x0) return touch('x', ra.x1 === rb.x0 ? ra.x1 : ra.x0, ra.z0, ra.z1, rb.z0, rb.z1);
  if (ra.z1 === rb.z0 || rb.z1 === ra.z0) return touch('z', ra.z1 === rb.z0 ? ra.z1 : ra.z0, ra.x0, ra.x1, rb.x0, rb.x1);
  return null;
}

/**
 * Where a part's fence is open to the other parts of its enclosure, in its local tiles: the side (0 front, 1 right
 * (+x), 2 back, 3 left, as the fence is built) and the span along it (local x for the front and back, local z for
 * the sides).
 * @returns {{ side: 0 | 1 | 2 | 3, from: number, to: number }[]}
 */
export function openSides(s, p) {
  if (p.kind !== 'enclosure') return [];
  const out = [];
  const f = frameOf(p);
  for (const q of partsOf(s, p)) {
    if (q === p) continue;
    const e = sharedSide(p, q);
    if (!e) continue;
    const a = e.axis === 'x' ? f.toLocal(e.at, e.from) : f.toLocal(e.from, e.at);
    const b = e.axis === 'x' ? f.toLocal(e.at, e.to) : f.toLocal(e.to, e.at);
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    const near = (v, t) => Math.abs(v - t) < 0.01;
    /** @type {0 | 1 | 2 | 3} */
    const side = near(mz, f.d / 2) ? 0 : near(mx, f.w / 2) ? 1 : near(mz, -f.d / 2) ? 2 : 3;
    const along = side % 2 === 0 ? [a[0], b[0]] : [a[1], b[1]];
    out.push({ side, from: Math.min(...along), to: Math.max(...along) });
  }
  return out;
}

/**
 * Where a poop pile lies in a (joined) enclosure: in which part, its local tiles there and its map tiles. A pile
 * picks a part by its serial, weighted by the parts' ground, then a spot in it; one part is just `poopSpot`.
 * @returns {{ part: object, lx: number, lz: number, x: number, z: number }}
 */
export function pileAt(s, p, serial) {
  const parts = partsOf(s, p);
  let part = parts[0];
  if (parts.length > 1) {
    let k = hashString(`pile:${part.id}:${serial}`) % groundOf(s, p);
    for (const q of parts) {
      k -= areaOf(q);
      if (k < 0) {
        part = q;
        break;
      }
    }
  }
  const spot = poopSpot(part, serial);
  const [x, z] = frameOf(part).toMap(spot.lx, spot.lz);
  return { part, lx: spot.lx, lz: spot.lz, x, z };
}

/** The piles lying in one part, with their spots in its local tiles (what the scene draws there). */
export function pilesIn(s, part) {
  const head = headOf(s, part);
  return (head.care?.poop ?? []).map((serial) => ({ serial, ...pileAt(s, head, serial) })).filter((q) => q.part === part).map(({ serial, lx, lz }) => ({ serial, lx, lz }));
}

/** Brings an enclosure's care up to the current shape (saves from before milestone 5 counted poop and portions). */
export function normalizeCare(p) {
  if (!Array.isArray(p.equipment)) p.equipment = [...STARTING_EQUIPMENT];
  // A joined part keeps only its equipment; the head holds the care.
  if (p.joined != null) return p;
  const c = p.care ?? {};
  const base = newCare();
  const care = { ...base, ...c };
  if (typeof c.poop === 'number') care.poop = Array.from({ length: c.poop }, (_, i) => i + 1);
  if (typeof c.feeder === 'number') care.feeder = {};
  care.nextPile = Math.max(care.nextPile ?? 1, ...care.poop.map((s) => s + 1), 1);
  p.care = care;
  if (typeof p.upgrade !== 'number') p.upgrade = 0;
  return p;
}
