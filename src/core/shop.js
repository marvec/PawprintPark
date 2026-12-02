// Buying for the animals (PRD §5, §6.4, §11.5): food and medicine go into the storehouse; equipment goes into an
// enclosure; habitat upgrades make an enclosure richer. Refusals come back as a `reason` (`build.reason.*` and
// `care.reason.*` in the strings table).

import { EQUIPMENT, FOODS, MEDICINES } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { equipmentSlots, headOf, isHouse, kitOf, partsOf, poolIn, slotsOf } from './enclosure.js';
import { storeRoom } from './economy.js';
import { spend } from './ledger.js';
import { equipmentLevel, isUnlocked } from './progression.js';

/** Food in a portion pack: `count` portions of one food, if the storehouse has room. */
export function buyFood(state, food, count) {
  if (!FOODS.includes(food) || !(count > 0)) return { ok: false, reason: 'unknown' };
  const cost = ECONOMY.foodPrices[food] * count;
  if (storeRoom(state) < count) return { ok: false, reason: 'store-full', cost, room: storeRoom(state) };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  spend(state, 'food', cost);
  state.store.food[food] = (state.store.food[food] ?? 0) + count;
  return { ok: true, cost };
}

export function buyMedicine(state, id, count = 1) {
  if (!MEDICINES.includes(id) || !(count > 0)) return { ok: false, reason: 'unknown' };
  const cost = ECONOMY.medicinePrice * count;
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  spend(state, 'vet', cost);
  state.store.medicine[id] = (state.store.medicine[id] ?? 0) + count;
  return { ok: true, cost };
}

/**
 * Whether a piece of equipment can go into an enclosure. A joined enclosure's places add up.
 * @returns {{ ok: true, cost: number } | { ok: false, reason: 'unknown' | 'locked' | 'house' | 'full' | 'has-pool' | 'coins', cost: number, level?: number }}
 */
export function checkEquipment(state, p, id) {
  const cost = ECONOMY.equipmentPrices[id] ?? 0;
  if (!p || p.kind !== 'enclosure' || !EQUIPMENT.includes(id)) return { ok: false, reason: 'unknown', cost };
  if (!isUnlocked(state, 'equipment', id)) return { ok: false, reason: 'locked', cost, level: equipmentLevel(id) };
  // The Reptile House has its tanks; equipment goes into enclosures and the aviary.
  if (isHouse(p)) return { ok: false, reason: 'house', cost };
  if (kitOf(state, p).length >= slotsOf(state, p)) return { ok: false, reason: 'full', cost };
  if (id === 'pool' && poolIn(state, p)) return { ok: false, reason: 'has-pool', cost };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  return { ok: true, cost };
}

/** Buys a piece of equipment; in a joined enclosure it goes into the first part with a free place. */
export function addEquipment(state, p, id) {
  const check = checkEquipment(state, p, id);
  if (!check.ok) return check;
  spend(state, 'equipment', check.cost);
  const part = partsOf(state, p).find((q) => q.equipment.length < equipmentSlots(q)) ?? p;
  part.equipment.push(id);
  return check;
}

/**
 * The next habitat upgrade's price, or null at level 3 (economy.md §3.8: 1×, 2×, 4× the enclosure's price; a
 * joined enclosure's price is its parts' prices added up).
 */
export function upgradeCost(state, p) {
  const head = headOf(state, p);
  const level = head.upgrade ?? 0;
  if (level >= ECONOMY.upgradeFactors.length) return null;
  const price = partsOf(state, head).reduce((s, q) => s + ECONOMY.enclosureCoins[q.size], 0);
  return price * ECONOMY.upgradeFactors[level];
}

export function upgradeEnclosure(state, part) {
  const p = headOf(state, part);
  const cost = upgradeCost(state, p);
  if (cost == null) return { ok: false, reason: 'max' };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  spend(state, 'building', cost);
  p.upgrade = (p.upgrade ?? 0) + 1;
  // A joined enclosure's upgrade is paid for every part, so each part keeps it after a split (joining.js).
  if (p.joined == null) for (const q of partsOf(state, p)) if (typeof q.ownUpgrade === 'number') q.ownUpgrade = Math.max(q.ownUpgrade, p.upgrade);
  return { ok: true, cost, level: p.upgrade };
}
