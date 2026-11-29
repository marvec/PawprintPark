// Escapes (PRD §13.2): a broken fence can let an animal out. It waits on the path in front of its enclosure; visitors
// nearby panic and some leave, and reputation drops. The keeper catches it by walking up and holding the action
// button (chores.js, `catch`); guards on shift catch any animal in their zone, and a dangerous one only by a guard or
// by the vet with a tranquilliser (a staff vet on shift, or the vet called out). A caught animal goes home; with the
// fence still broken it may get out again.
//
// An animal that is out keeps its enclosure (`enclosure`) and carries `escape`: where it is (tiles) and since when.
// It eats and drinks nothing while out, and its happiness heads lower.

import { CARE, NEEDS } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { enclosuresOf } from './care.js';
import { boostReputation } from './economy.js';
import { isHouse } from './enclosure.js';
import { vetCost } from './illness.js';
import { spend } from './ledger.js';
import { residentsOf } from './needs.js';
import { doorTile } from './paths.js';
import { progressOf } from './progression.js';
import { createRng, hashString } from './rng.js';
import { HOURS_PER_DAY, isZooOpen, MINUTES_PER_HOUR } from './time.js';
import { crowdOf } from './visitors.js';

/** Whether a species can only be caught by a guard or with a tranquilliser. */
export const isDangerous = (species) => NEEDS[species]?.contact === 'dangerous';

/** The animals on the loose. */
export const escapedOf = (state) => state.animals.filter((a) => a.escape);

/**
 * Where an animal that got out waits: on the path in front of its enclosure, a little to one side (tiles, the
 * middle of a tile).
 */
export function escapeSpot(p, rng) {
  const d = doorTile(p);
  const side = Math.round((rng.next() - 0.5) * 3);
  const [sx, sz] = p.rot % 2 ? [0, 1] : [1, 0];
  return { x: d.x + 0.5 + sx * side, z: d.z + 0.5 + sz * side };
}

/**
 * Lets an animal out of its enclosure now: it goes on the path in front, visitors panic (a share of the crowd leaves at
 * once) and reputation drops. Used by the hourly chance and the dev helper.
 * @returns {object | null} the `escape` event, or null when it can't get out (already out, gone)
 */
export function letOut(state, a, minute, rng = createRng(hashString(`${state.seed}:escape-spot:${a.id}:${minute}`))) {
  const p = state.placements.find((q) => q.id === a.enclosure);
  if (!p || a.escape) return null;
  const at = escapeSpot(p, rng);
  a.escape = { minute, x: at.x, z: at.z };
  const kind = isDangerous(a.species) ? 'dangerous' : 'ordinary';
  boostReputation(state, -ECONOMY.escapeRep[kind], minute);
  const c = crowdOf(state);
  let left = 0;
  if (isZooOpen(minute) && c.inPark > 0) {
    const keep = 1 - ECONOMY.escapeLeave[kind];
    left = Math.round(c.inPark * ECONOMY.escapeLeave[kind]);
    c.arrivals = c.arrivals.map((n) => Math.floor(n * keep));
    c.inPark = c.arrivals.reduce((s, n) => s + n, 0);
  }
  const y = progressOf(state).year;
  if (y) y.escapes = (y.escapes ?? 0) + 1;
  return { type: 'escape', animal: a.id, enclosure: p.id, dangerous: kind === 'dangerous', left, x: at.x, z: at.z };
}

/**
 * Brings an animal back to its enclosure.
 * @param {'keeper' | 'guard' | 'vet'} by
 */
export function catchAnimal(state, a, by, minute, staffId = null) {
  if (!a?.escape) return { ok: false, reason: 'home' };
  a.escape = null;
  return { ok: true, event: { type: 'caught', animal: a.id, enclosure: a.enclosure, by, ...(staffId != null ? { staff: staffId } : {}), minute } };
}

/**
 * Whether the keeper can catch an animal by hand: only one that isn't dangerous.
 * @returns {{ ok: true } | { ok: false, reason: 'home' | 'dangerous' }}
 */
export function canCatch(a) {
  if (!a?.escape) return { ok: false, reason: 'home' };
  if (isDangerous(a.species)) return { ok: false, reason: 'dangerous' };
  return { ok: true };
}

/** What the vet with a tranquilliser costs for a species. */
export const tranquilliserCost = (species) => Math.round(vetCost(species) * ECONOMY.tranquilliserFactor);

/**
 * Whether the vet can be called out with a tranquilliser for an animal on the loose.
 * @returns {{ ok: true, cost: number } | { ok: false, reason: 'home' | 'called' | 'coins', cost: number }}
 */
export function canTranquillise(state, a) {
  const cost = tranquilliserCost(a.species);
  if (!a.escape) return { ok: false, reason: 'home', cost };
  if ((state.vetCalls ?? []).some((c) => c.animal === a.id && c.kind === 'tranquilliser')) return { ok: false, reason: 'called', cost };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  return { ok: true, cost };
}

/** Calls the vet out with a tranquilliser: pays now; the vet arrives like a call-out and catches the animal. */
export function callTranquilliser(state, a, minute) {
  const can = canTranquillise(state, a);
  if (!can.ok) return can;
  spend(state, 'vet', can.cost);
  const arrive = minute + ECONOMY.vetDelayHours * MINUTES_PER_HOUR;
  state.vetCalls.push({ animal: a.id, arrive, kind: 'tranquilliser' });
  return { ok: true, cost: can.cost, arrive };
}

/**
 * The hour's escapes: from each enclosure with a broken fence (not a house, whose animals stay behind glass), one
 * animal may get out, unless one of them is out already. None while the tutorial keeps the animals safe.
 * @returns {object[]} events
 */
export function escapesHour(state, hour, gentle = false) {
  if (gentle) return [];
  const minute = hour * MINUTES_PER_HOUR;
  const events = [];
  for (const p of enclosuresOf(state)) {
    if (!p.care.broken || isHouse(p)) continue;
    const residents = residentsOf(state, p.id);
    if (!residents.length || residents.some((a) => a.escape)) continue;
    const rng = createRng(hashString(`${state.seed}:escape:${p.id}:${hour}`));
    if (rng.next() >= CARE.escapeChance) continue;
    const e = letOut(state, rng.pick(residents), minute, rng);
    if (e) events.push(e);
  }
  return events;
}

/**
 * Staff on shift catch animals on the loose from their zone: a guard any animal, a vet any animal with a tranquilliser
 * (dangerous ones need one). One animal each per hour.
 * @param {(m: object) => number[]} zoneIdsOf the enclosure ids someone works in (all for the whole zoo)
 * @returns {object[]} events
 */
export function staffCatch(state, hour, onShift, zoneIdsOf) {
  const out = escapedOf(state);
  if (!out.length) return [];
  const minute = hour * MINUTES_PER_HOUR;
  const events = [];
  for (const m of state.staff ?? []) {
    if ((m.role !== 'guard' && m.role !== 'vet') || !onShift(m, hour % HOURS_PER_DAY)) continue;
    const zone = new Set(zoneIdsOf(m));
    const a = out.find((b) => b.escape && zone.has(b.enclosure));
    if (!a) continue;
    const r = catchAnimal(state, a, m.role, minute, m.id);
    m.task = { enclosure: a.enclosure, kind: 'catch', minute };
    events.push(r.event);
  }
  return events;
}

/** The vet called out with a tranquilliser arrives: the animal is caught (or it was home already). */
export function tranquilliserArrives(state, a, minute) {
  const r = catchAnimal(state, a, 'vet', minute);
  return r.ok ? r.event : { type: 'vet-idle', animal: a.id };
}
