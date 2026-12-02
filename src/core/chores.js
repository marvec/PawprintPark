// Keeper chores (PRD §4): walk up to the target and press the action button; a ring fills for 1–2 seconds and the
// chore is done. Chores: fill a feeder, fill water, pick up poop, clean the enclosure, give medicine, pet, brush, give a
// treat, repair a fence, clean the toilets, pick up litter, and catch an animal on the loose (PRD §13.2: walk up to
// it and hold the action button; not a dangerous one). Food and medicine come out of the storehouse. Staff do the
// same chores through `doChore` (staff.js).
//
// Which chores the keeper can do depends on where the keeper stands: inside an enclosure (through its keeper gate)
// for most of them, within reach of the feeder, the water point or a poop pile for those, and near the fence (inside
// or out) to repair it. Dangerous animals only take treats through a feeding chute.

import { CARE, NEEDS } from '../data/animals.js';
import { canMedicate, medicate } from './illness.js';
import { dailyNeed, feederCount, feederStatus, freshness } from './care.js';
import { enclosureAt, equipmentLayout, frameOf, isHouse, partsOf, pileAt, wearsKit } from './enclosure.js';
import { doorTile, footprintRect } from './paths.js';
import { residentsOf } from './needs.js';
import { canCatch, catchAnimal } from './escapes.js';
import { MINUTES_PER_HOUR } from './time.js';

/**
 * Each chore: how long the ring takes (real seconds), the XP it is worth (economy.md §5) and its icon. `hold`: the
 * action button must be held until the ring is full (letting go stops it).
 */
export const CHORES = {
  catch: { seconds: 2.0, xp: 8, icon: 'hand', hold: true },
  medicine: { seconds: 1.6, xp: 10, icon: 'pill' },
  feed: { seconds: 1.5, xp: 2, icon: 'food' },
  water: { seconds: 1.2, xp: 1, icon: 'water' },
  poop: { seconds: 1.0, xp: 1, icon: 'trash' },
  repair: { seconds: 2.0, xp: 3, icon: 'wrench' },
  fix: { seconds: 1.8, xp: 2, icon: 'wrench' },
  clean: { seconds: 2.0, xp: 5, icon: 'sparkle' },
  treat: { seconds: 1.0, xp: 2, icon: 'gift' },
  pet: { seconds: 1.2, xp: 2, icon: 'hand' },
  brush: { seconds: 1.6, xp: 2, icon: 'brush' },
  toilet: { seconds: 2.0, xp: 3, icon: 'sparkle' },
  litter: { seconds: 1.2, xp: 1, icon: 'trash' },
};

/** Litter pieces the keeper picks up in one go. */
export const LITTER_PICK = 10;

/** How close (tiles) the keeper must stand to the feeder, a water point, a pile, a fence or the chute. */
export const REACH = 1.7;

/**
 * @typedef {{ kind: keyof typeof CHORES, enclosure: number | null, animal?: number, serial?: number, x: number, z: number,
 *   ok: boolean, reason?: string, extra?: boolean }} Chore
 *   `x`, `z`: where the target is (tiles); `ok` false with a `reason` when it can't be done (e.g. no food in stock);
 *   `extra`: not needed now (filling a feeder that already holds today's food).
 */

const dist = (k, x, z) => Math.hypot(k.x - x, k.z - z);

/** Distance from a point to a footprint's edge (its fence), inside or out. */
function fenceDistance(p, x, z) {
  const r = footprintRect(p);
  const inX = x >= r.x0 && x <= r.x1;
  const inZ = z >= r.z0 && z <= r.z1;
  if (inX && inZ) return Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z);
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/** Map positions (tiles) of every piece of equipment of a kind, in all the enclosure's parts. */
export function equipmentAt(state, p, id) {
  return partsOf(state, p).flatMap((part) => {
    const f = frameOf(part);
    return equipmentLayout(part)
      .filter((q) => q.id === id)
      .map((q) => {
        const [x, z] = f.toMap(q.lx, q.lz);
        return { x, z };
      });
  });
}

/** Whether the feeders want filling: some food the residents eat is below today's need, or the food has gone off. */
export function feederWants(state, p, minute) {
  if (freshness(p.care, minute) === 'rotten') return true;
  return feederStatus(state, p).some((f) => f.need > 0 && f.have < f.need);
}

/** Whether the feeders have room for more of some food the residents eat. */
export function feederRoom(state, p) {
  return Object.entries(dailyNeed(state, p)).some(([food, n]) => (p.care.feeder[food] ?? 0) < n * CARE.feederDays * feederCount(state, p));
}

/** Every chore the keeper could do from where they stand, most urgent first. */
export function choresNear(state, keeper, minute) {
  /** @type {Chore[]} */
  const out = [];
  const here = enclosureAt(state, keeper.x, keeper.z);
  for (const p of state.placements) {
    if (p.kind !== 'enclosure' || p.joined != null) continue;
    const care = p.care;
    const inHere = here === p;
    // Repairs work from either side of the fence (any part's).
    if ((care.broken || care.fence < 70) && Math.min(...partsOf(state, p).map((q) => fenceDistance(q, keeper.x, keeper.z))) <= REACH) {
      out.push({ kind: 'repair', enclosure: p.id, x: keeper.x, z: keeper.z, ok: true });
    }
    // Treats for dangerous animals go through the chute, from outside too.
    const chute = equipmentAt(state, p, 'chute').find((c) => dist(keeper, c.x, c.z) <= REACH + 0.5);
    if (!inHere && !chute) continue;
    const residents = residentsOf(state, p.id);
    const house = isHouse(p);
    if (inHere) {
      // In a house the feeding and water bowls are at the tanks; anywhere inside will do.
      const feeders = equipmentAt(state, p, 'feeder');
      const feeder = house ? { x: keeper.x, z: keeper.z } : feeders.find((f) => dist(keeper, f.x, f.z) <= REACH);
      if (feeder && residents.length && feederRoom(state, p)) {
        // Below today's need it's a real chore; above it, filling more is possible but overfeeds (PRD §6.4).
        const need = dailyNeed(state, p);
        const lacking = Object.keys(need).filter((food) => !(state.store.food[food] > 0));
        const all = Object.keys(need).length === lacking.length;
        const extra = !feederWants(state, p, minute);
        out.push({ kind: 'feed', enclosure: p.id, x: feeder.x, z: feeder.z, ok: !all, reason: all ? 'no-food' : undefined, extra });
      }
      const waters = equipmentAt(state, p, 'water');
      const water = house ? { x: keeper.x, z: keeper.z } : waters.find((w) => dist(keeper, w.x, w.z) <= REACH);
      if (water && (care.water < 90 || care.waterQuality < 80)) out.push({ kind: 'water', enclosure: p.id, x: water.x, z: water.z, ok: true });
      // The nearest poop pile in reach.
      let best = null;
      for (const serial of care.poop) {
        const { x, z } = pileAt(state, p, serial);
        const d = dist(keeper, x, z);
        if (d <= REACH && (!best || d < best.d)) best = { serial, x, z, d };
      }
      if (best) out.push({ kind: 'poop', enclosure: p.id, serial: best.serial, x: best.x, z: best.z, ok: true });
      if (care.cleanliness < 95) out.push({ kind: 'clean', enclosure: p.id, x: keeper.x, z: keeper.z, ok: true });
      // Worn equipment (PRD §9), from anywhere inside.
      if ((care.kit ?? 100) < 70 && wearsKit(state, p)) out.push({ kind: 'fix', enclosure: p.id, x: keeper.x, z: keeper.z, ok: true });
    }
    for (const a of residents) {
      const n = NEEDS[a.species];
      if (inHere && a.illness) {
        const can = canMedicate(state, a);
        out.push({ kind: 'medicine', enclosure: p.id, animal: a.id, x: keeper.x, z: keeper.z, ok: can.ok, reason: can.ok ? undefined : can.reason });
      }
      for (const kind of /** @type {const} */ (['treat', 'pet', 'brush'])) {
        const by = careBy(n, kind, inHere, !!chute);
        if (!by) continue;
        const ready = careReady(a, kind, minute);
        out.push({ kind, enclosure: p.id, animal: a.id, x: keeper.x, z: keeper.z, ok: ready, reason: ready ? undefined : 'cooldown' });
      }
    }
  }
  // Visitors' mess: the toilets from their door, litter anywhere outside the enclosures (janitors' work, PRD §9).
  const crowd = state.crowd;
  if (crowd && !here) {
    for (const t of state.placements) {
      if (t.kind !== 'toilet' || crowd.toilets >= 90) continue;
      const d = doorTile(t);
      if (dist(keeper, d.x + 0.5, d.z + 0.5) <= REACH + 1) {
        out.push({ kind: 'toilet', enclosure: t.id, x: d.x + 0.5, z: d.z + 0.5, ok: true });
        break;
      }
    }
    // At a bin that's getting full, picking up litter empties it too (PRD §9: bins).
    const bin = (crowd.bins ?? 0) >= 1 ? state.placements.find((b) => b.kind === 'bin' && dist(keeper, doorTile(b).x + 0.5, doorTile(b).z + 0.5) <= REACH + 1) : null;
    if (bin || crowd.litter >= 1) out.push({ kind: 'litter', enclosure: bin?.id ?? null, x: keeper.x, z: keeper.z, ok: true });
  }
  // An animal on the loose in reach (PRD §13.2): a dangerous one needs a guard or the vet with a tranquilliser.
  if (!here) {
    for (const a of state.animals) {
      if (!a.escape || dist(keeper, a.escape.x, a.escape.z) > CARE.catchReach) continue;
      const can = canCatch(a);
      out.push({ kind: 'catch', enclosure: a.enclosure, animal: a.id, x: a.escape.x, z: a.escape.z, ok: can.ok, reason: can.ok ? undefined : can.reason });
    }
  }
  const order = Object.keys(CHORES);
  return out.sort((a, b) => Number(b.ok) - Number(a.ok) || Number(!!a.extra) - Number(!!b.extra) || order.indexOf(a.kind) - order.indexOf(b.kind));
}

/**
 * Whether an animal takes a kind of care, and how: tame ones are petted and brushed and take treats by hand, wild
 * ones only take treats by hand, dangerous ones only through a chute (PRD §6.8).
 * @returns {null | 'hand' | 'chute'}
 */
export function careBy(n, kind, inside, chute) {
  if (n.contact === 'dangerous') return kind === 'treat' && chute ? 'chute' : null;
  if (!inside) return null;
  if (kind === 'treat') return 'hand';
  return n.contact === 'tame' ? 'hand' : null;
}

/** Whether the cooldown since the last time is over. */
export const careReady = (a, kind, minute) => a.care?.[kind] == null || minute - a.care[kind] >= CARE.careCooldownHours * MINUTES_PER_HOUR;

/** The chore the action button does: the most urgent one that can be done, else the most urgent one. */
export const bestChore = (state, keeper, minute) => choresNear(state, keeper, minute)[0] ?? null;

/**
 * Does a chore (when its ring is full). Returns what happened for the toast.
 * @param {Chore} c
 * @returns {{ ok: boolean, reason?: string, xp?: number, added?: Record<string, number>, short?: string[], event?: object }}
 */
export function doChore(state, c, minute) {
  if (c.kind === 'catch') {
    const a = state.animals.find((b) => b.id === c.animal);
    const can = canCatch(a);
    if (!can.ok) return { ok: false, reason: a ? can.reason : 'gone' };
    return { ok: true, xp: CHORES.catch.xp, event: catchAnimal(state, a, 'keeper', minute).event };
  }
  if (c.kind === 'litter' || c.kind === 'toilet') {
    const crowd = state.crowd;
    if (!crowd) return { ok: false, reason: 'gone' };
    const bin = c.kind === 'litter' && c.enclosure != null ? state.placements.find((b) => b.id === c.enclosure && b.kind === 'bin') : null;
    if (c.kind === 'toilet') crowd.toilets = 100;
    else if (crowd.litter < 1 && !(bin && crowd.bins >= 1)) return { ok: false, reason: 'gone' };
    else {
      crowd.litter = Math.max(0, crowd.litter - LITTER_PICK);
      // Emptying one bin: its share of what the bins hold.
      if (bin) crowd.bins = Math.max(0, crowd.bins - crowd.bins / Math.max(1, state.placements.filter((b) => b.kind === 'bin').length));
    }
    return { ok: true, xp: CHORES[c.kind].xp };
  }
  const p = state.placements.find((q) => q.id === c.enclosure);
  if (!p) return { ok: false, reason: 'gone' };
  const care = p.care;
  const xp = CHORES[c.kind].xp;
  switch (c.kind) {
    case 'feed': {
      // Rotten food is thrown out first. Each food is topped up to today's need; a feeder that already holds that
      // gets another day's worth, up to what the feeders hold (which is how animals get overfed).
      if (freshness(care, minute) === 'rotten') {
        care.feeder = {};
        care.fedAt = null;
      }
      const need = dailyNeed(state, p);
      const added = {};
      const short = [];
      for (const [food, n] of Object.entries(need)) {
        const cap = n * CARE.feederDays * feederCount(state, p);
        const have = care.feeder[food] ?? 0;
        const want = Math.max(0, Math.min(have < n ? n : have + n, cap) - have);
        const take = Math.min(want, state.store.food[food] ?? 0);
        if (take < want) short.push(food);
        if (!take) continue;
        state.store.food[food] -= take;
        care.feeder[food] = have + take;
        added[food] = take;
      }
      if (!Object.keys(added).length) return { ok: false, reason: 'no-food', short };
      // The feeder's age blends by portions: topping up with fresh food freshens it.
      const before = Object.values(care.feeder).reduce((n, v) => n + v, 0) - Object.values(added).reduce((n, v) => n + v, 0);
      const fresh = Object.values(added).reduce((n, v) => n + v, 0);
      care.fedAt = care.fedAt == null || before <= 0 ? minute : Math.round((care.fedAt * before + minute * fresh) / (before + fresh));
      return { ok: true, xp, added, short };
    }
    case 'water':
      care.water = 100;
      care.waterQuality = 100;
      return { ok: true, xp };
    case 'poop': {
      if (!care.poop.includes(c.serial)) return { ok: false, reason: 'gone' };
      care.poop = care.poop.filter((s) => s !== c.serial);
      care.cleanliness = Math.min(100, care.cleanliness + CARE.pileCleanliness);
      return { ok: true, xp };
    }
    case 'clean':
      care.cleanliness = 100;
      return { ok: true, xp };
    case 'repair':
      care.fence = 100;
      care.broken = false;
      return { ok: true, xp };
    case 'fix':
      care.kit = 100;
      return { ok: true, xp };
    case 'medicine': {
      const a = state.animals.find((b) => b.id === c.animal);
      if (!a) return { ok: false, reason: 'gone' };
      const r = medicate(state, a, minute);
      return r.ok ? { ok: true, xp, event: { type: 'treated', animal: a.id, illness: r.illness } } : { ok: false, reason: r.reason };
    }
    default: {
      // Pet, brush or treat: a happiness boost and hearts, then a cooldown.
      const a = state.animals.find((b) => b.id === c.animal);
      if (!a) return { ok: false, reason: 'gone' };
      if (!careReady(a, c.kind, minute)) return { ok: false, reason: 'cooldown' };
      a.care[c.kind] = minute;
      a.stats.happiness = Math.min(100, a.stats.happiness + CARE.careBoost[c.kind]);
      if (c.kind === 'treat') a.stats.food = Math.min(100, a.stats.food + 5);
      return { ok: true, xp, event: { type: 'hearts', animal: a.id, kind: c.kind } };
    }
  }
}
