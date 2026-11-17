// Buying for the animals (PRD §5, §6.4, §11.5): food and medicine go into the storehouse; equipment goes into an
// enclosure; habitat upgrades make an enclosure richer. Refusals come back as a `reason` (`build.reason.*` and
// `care.reason.*` in the strings table).

import { EQUIPMENT, FOODS, MEDICINES } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { biomePool, equipmentSlots, isHouse } from './enclosure.js';

/** Food in a portion pack: `count` portions of one food. */
export function buyFood(state, food, count) {
  if (!FOODS.includes(food) || !(count > 0)) return { ok: false, reason: 'unknown' };
  const cost = ECONOMY.foodPrices[food] * count;
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  state.coins -= cost;
  state.store.food[food] = (state.store.food[food] ?? 0) + count;
  return { ok: true, cost };
}

export function buyMedicine(state, id, count = 1) {
  if (!MEDICINES.includes(id) || !(count > 0)) return { ok: false, reason: 'unknown' };
  const cost = ECONOMY.medicinePrice * count;
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  state.coins -= cost;
  state.store.medicine[id] = (state.store.medicine[id] ?? 0) + count;
  return { ok: true, cost };
}

/**
 * Whether a piece of equipment can go into an enclosure.
 * @returns {{ ok: true, cost: number } | { ok: false, reason: 'unknown' | 'house' | 'full' | 'has-pool' | 'coins', cost: number }}
 */
export function checkEquipment(state, p, id) {
  const cost = ECONOMY.equipmentPrices[id] ?? 0;
  if (!p || p.kind !== 'enclosure' || !EQUIPMENT.includes(id)) return { ok: false, reason: 'unknown', cost };
  // The Reptile House has its tanks; equipment goes into enclosures and the aviary.
  if (isHouse(p)) return { ok: false, reason: 'house', cost };
  if (p.equipment.length >= equipmentSlots(p)) return { ok: false, reason: 'full', cost };
  if (id === 'pool' && (biomePool(p) || p.equipment.includes('pool'))) return { ok: false, reason: 'has-pool', cost };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  return { ok: true, cost };
}

export function addEquipment(state, p, id) {
  const check = checkEquipment(state, p, id);
  if (!check.ok) return check;
  state.coins -= check.cost;
  p.equipment.push(id);
  return check;
}

/** The next habitat upgrade's price, or null at level 3 (economy.md §3.8: 1×, 2×, 4× the enclosure's price). */
export function upgradeCost(p) {
  const level = p.upgrade ?? 0;
  if (level >= ECONOMY.upgradeFactors.length) return null;
  return ECONOMY.enclosureCoins[p.size] * ECONOMY.upgradeFactors[level];
}

export function upgradeEnclosure(state, p) {
  const cost = upgradeCost(p);
  if (cost == null) return { ok: false, reason: 'max' };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  state.coins -= cost;
  p.upgrade = (p.upgrade ?? 0) + 1;
  return { ok: true, cost, level: p.upgrade };
}
