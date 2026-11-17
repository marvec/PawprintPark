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
 *   water: number, waterQuality: number, fence: number, broken: boolean, nextPile: number }} EnclosureCare
 *   - `poop`: the piles on the ground, each a serial number (its spot comes from the serial, `poopSpot`);
 *   - `feeder`: portions in the feeders by food; `fedAt`: the minute the oldest food in them went in (null if empty);
 *   - `water` 0–100 full; `waterQuality`, `cleanliness` and `fence` (condition) 0–100; `broken`: the fence has a gap.
 */

/** A clean, empty enclosure's care: empty feeders and water points, a new fence. */
export function newCare() {
  return { cleanliness: 100, poop: [], feeder: {}, fedAt: null, water: 0, waterQuality: 100, fence: 100, broken: false, nextPile: 1 };
}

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

/** The enclosure the point (tiles) is in, or null. */
export const enclosureAt = (state, x, z) => state.placements.find((p) => p.kind === 'enclosure' && inside(p, x, z)) ?? null;

/** The fence's look: new, worn or broken (the approved wear states). */
export const wearOf = (care, wornBelow = 50) => (care.broken ? 'broken' : care.fence < wornBelow ? 'worn' : 'new');

/** The tiles of ground inside (the footprint's area). */
export const areaOf = (p) => {
  const r = footprintRect(p);
  return r.w * r.d;
};

/** Brings an enclosure's care up to the current shape (saves from before milestone 5 counted poop and portions). */
export function normalizeCare(p) {
  const c = p.care ?? {};
  const base = newCare();
  const care = { ...base, ...c };
  if (typeof c.poop === 'number') care.poop = Array.from({ length: c.poop }, (_, i) => i + 1);
  if (typeof c.feeder === 'number') care.feeder = {};
  care.nextPile = Math.max(care.nextPile ?? 1, ...care.poop.map((s) => s + 1), 1);
  p.care = care;
  if (!Array.isArray(p.equipment)) p.equipment = [...STARTING_EQUIPMENT];
  if (typeof p.upgrade !== 'number') p.upgrade = 0;
  return p;
}
