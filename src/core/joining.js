// Joining and splitting enclosures (PRD §5): two enclosures of the same biome that share a side become one, which is
// how enclosures grow past XL. The fence between them comes down; their animals, equipment, care and habitat level
// are shared. A joined enclosure can be split back into its parts.
//
// Only the decision is stored: each part but the first carries `joined` (the head's id). The parts keep their own
// footprints, doors and paths, so build mode's path rules don't change; what they share lives on the head
// (core/enclosure.js: `headOf`, `partsOf`).

import { NEEDS } from '../data/animals.js';
import { compatibility } from './animals.js';
import { leaveZones } from './areas.js';
import { areaOf, groundOf, headOf, isHouse, JOIN_MIN_SIDE, newCare, partsOf, pileAt, sharedSide } from './enclosure.js';

/**
 * @typedef {'unknown' | 'same' | 'biome' | 'house' | 'apart' | 'mix'} JoinRefusal
 * @typedef {'unknown' | 'not-joined' | 'no-feeder' | 'crowded'} SplitRefusal
 */

const enclosure = (state, id) => state.placements.find((p) => p.id === id && p.kind === 'enclosure') ?? null;
const residents = (state, head) => state.animals.filter((a) => a.enclosure === head.id);

/**
 * The longest side any part of one enclosure shares with any part of the other (0 when they don't touch), and the
 * two parts that share it.
 */
export function joinSide(state, a, b) {
  let best = { length: 0, parts: /** @type {object[]} */ ([]) };
  for (const p of partsOf(state, a)) {
    for (const q of partsOf(state, b)) {
      const e = sharedSide(p, q);
      if (e && e.length > best.length) best = { length: e.length, parts: [p, q] };
    }
  }
  return best;
}

/**
 * Whether two enclosures can be joined: both enclosures of the same biome, neither a house or the aviary (their
 * walls and nets are buildings of their own), sharing a side of at least `JOIN_MIN_SIDE` tiles, and no animals that
 * must never live together.
 * @returns {{ ok: true } | { ok: false, reason: JoinRefusal }}
 */
export function checkJoin(state, aId, bId) {
  const a = headOf(state, enclosure(state, aId));
  const b = headOf(state, enclosure(state, bId));
  if (!a || !b) return { ok: false, reason: 'unknown' };
  if (a === b) return { ok: false, reason: 'same' };
  if (isHouse(a) || isHouse(b) || a.biome === 'aviary' || b.biome === 'aviary') return { ok: false, reason: 'house' };
  if (a.biome !== b.biome) return { ok: false, reason: 'biome' };
  if (joinSide(state, a, b).length < JOIN_MIN_SIDE) return { ok: false, reason: 'apart' };
  const mine = residents(state, a);
  const theirs = residents(state, b);
  if (mine.some((x) => theirs.some((y) => compatibility(x.species, y.species) === 'never'))) return { ok: false, reason: 'mix' };
  return { ok: true };
}

/**
 * Joins enclosure `bId` into `aId` (free; both are already paid for). `aId`'s enclosure leads: its id, its name (or
 * the other's when it has none). The habitat level is the bigger enclosure's. Care merges by ground: cleanliness,
 * water and water quality are averaged by area, the fence is as good as the weaker one (and broken if either is),
 * the feeders' food adds up and the piles move over. The other's animals move in.
 * @returns {{ ok: true, head: number } | { ok: false, reason: JoinRefusal }}
 */
export function joinEnclosures(state, aId, bId) {
  const check = checkJoin(state, aId, bId);
  if (!check.ok) return check;
  const head = headOf(state, enclosure(state, aId));
  const other = headOf(state, enclosure(state, bId));
  const ha = groundOf(state, head);
  const oa = groundOf(state, other);
  const w = ha / (ha + oa);
  const c = head.care;
  const o = other.care;
  const mix = (k) => Math.round((c[k] * w + o[k] * (1 - w)) * 10) / 10;
  const feeder = { ...c.feeder };
  for (const [food, n] of Object.entries(o.feeder)) feeder[food] = (feeder[food] ?? 0) + n;
  const fed = [c.fedAt, o.fedAt].filter((m) => m != null);
  let next = c.nextPile;
  head.care = {
    ...c,
    cleanliness: mix('cleanliness'),
    water: mix('water'),
    waterQuality: mix('waterQuality'),
    fence: Math.min(c.fence, o.fence),
    broken: c.broken || o.broken,
    feeder,
    fedAt: fed.length ? Math.min(...fed) : null,
    poop: [...c.poop, ...o.poop.map(() => next++)],
  };
  head.care.nextPile = next;
  // Each part remembers its own habitat level for a split (saves from before this kept none: the join's level).
  for (const [h, list] of [[head, partsOf(state, head)], [other, partsOf(state, other)]]) {
    for (const p of list) if (typeof p.ownUpgrade !== 'number') p.ownUpgrade = h.upgrade ?? 0;
  }
  head.upgrade = oa > ha ? other.upgrade ?? 0 : head.upgrade ?? 0;
  if (head.name == null && other.name != null) head.name = other.name;
  for (const p of partsOf(state, other)) {
    p.joined = head.id;
    delete p.care;
    delete p.name;
    delete p.upgrade;
  }
  for (const a of state.animals) if (a.enclosure === other.id) a.enclosure = head.id;
  // The joined-in enclosure's place in the work areas and staff zones goes to the head.
  leaveZones(state, [other.id], head.id);
  return { ok: true, head: head.id };
}

/**
 * Where the animals go when an enclosure splits: all of them stay in the head part when they fit its ground;
 * otherwise each species moves as one group (the roomiest first) to the part with the most room left. Null when a
 * species fits nowhere.
 * @returns {Map<number, object> | null} animal id → part
 */
export function splitHomes(state, head) {
  const parts = partsOf(state, head);
  const list = residents(state, head);
  const homes = new Map();
  const need = (as) => as.reduce((s, a) => s + NEEDS[a.species].space, 0);
  if (need(list) <= areaOf(head)) {
    for (const a of list) homes.set(a.id, head);
    return homes;
  }
  const room = new Map(parts.map((p) => [p, areaOf(p)]));
  const bySpecies = [...new Set(list.map((a) => a.species))].map((sp) => list.filter((a) => a.species === sp));
  bySpecies.sort((x, y) => need(y) - need(x) || x[0].id - y[0].id);
  for (const group of bySpecies) {
    const n = need(group);
    const part = parts.reduce((best, p) => (room.get(p) > room.get(best) ? p : best), parts[0]);
    if (room.get(part) < n) return null;
    room.set(part, room.get(part) - n);
    for (const a of group) homes.set(a.id, part);
  }
  return homes;
}

/**
 * Whether a joined enclosure can be split: every part needs its own feeder and water point (PRD §5), and the animals
 * need room in some part.
 * @returns {{ ok: true } | { ok: false, reason: SplitRefusal }}
 */
export function checkSplit(state, id) {
  const p = enclosure(state, id);
  if (!p) return { ok: false, reason: 'unknown' };
  const parts = partsOf(state, p);
  if (parts.length < 2) return { ok: false, reason: 'not-joined' };
  if (parts.some((q) => !q.equipment.includes('feeder') || !q.equipment.includes('water'))) return { ok: false, reason: 'no-feeder' };
  if (!splitHomes(state, parts[0])) return { ok: false, reason: 'crowded' };
  return { ok: true };
}

/**
 * Splits a joined enclosure back into its parts. Each part keeps its own equipment; the head keeps the name. Every
 * part gets the shared cleanliness, water and fence, and its own habitat level (from before the join, or bought while
 * joined); the piles stay in the part they lie in, the food divides by feeders, and the animals go where `splitHomes`
 * says.
 * @returns {{ ok: true, parts: number[] } | { ok: false, reason: SplitRefusal }}
 */
export function splitEnclosure(state, id) {
  const check = checkSplit(state, id);
  if (!check.ok) return check;
  const parts = partsOf(state, enclosure(state, id));
  const head = parts[0];
  const c = head.care;
  const homes = splitHomes(state, head);
  const piles = new Map(parts.map((p) => [p, []]));
  for (const serial of c.poop) piles.get(pileAt(state, head, serial).part).push(serial);
  const feeders = parts.map((p) => p.equipment.filter((e) => e === 'feeder').length);
  const total = feeders.reduce((s, n) => s + n, 0);
  const food = parts.map(() => ({}));
  for (const [kind, n] of Object.entries(c.feeder)) {
    let left = n;
    parts.forEach((_, i) => {
      if (i === 0) return;
      const share = Math.floor((n * feeders[i]) / total);
      food[i][kind] = share;
      left -= share;
    });
    food[0][kind] = left;
  }
  const level = head.upgrade ?? 0;
  parts.forEach((p, i) => {
    const has = Object.values(food[i]).some((k) => k > 0);
    const care = { ...newCare(), ...c, poop: piles.get(p), feeder: food[i], fedAt: has ? c.fedAt : null };
    p.care = care;
    // Each part goes back to its own level (raised by upgrades bought while joined); older saves: the join's.
    p.upgrade = typeof p.ownUpgrade === 'number' ? p.ownUpgrade : level;
    delete p.ownUpgrade;
    if (i > 0) {
      delete p.joined;
      p.name = null;
    }
  });
  for (const a of state.animals) if (homes.has(a.id)) a.enclosure = homes.get(a.id).id;
  // The tutorial's pen (goals.js) follows its sheep to the part she lives in now.
  const t = state.tutorial;
  if (t && parts.some((p) => p.id === t.enclosure) && homes.has(t.sheep)) t.enclosure = homes.get(t.sheep).id;
  return { ok: true, parts: parts.map((p) => p.id) };
}
