// The world state: everything a save holds. It stores seeds and decisions; the map, the paths and every model are
// regenerated from them (CLAUDE.md). Plain JSON-safe data, so a save is JSON.stringify of it.
//
// Loading merges the save over a fresh default state, so fields added later get their defaults and old saves keep
// loading (handbook §8).

import { ECONOMY } from '../data/economy.js';
import { createAnimal, normalizeAnimal } from './animals.js';
import { newCare, normalizeCare, STARTING_EQUIPMENT } from './enclosure.js';
import { startKeeper } from './keeper.js';
import { startingLayout } from './layout.js';
import { startingPlots } from './plots.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, createClock } from './time.js';

/** Version 2 (milestone 5) adds the animal model, enclosure care and equipment, the storehouse and the vet. */
export const SAVE_VERSION = 2;
export const DEFAULT_ZOO_NAME = 'Pawprint Park';

/**
 * @typedef {import('./animals.js').Animal} Animal
 * @typedef {import('./animals.js').Remembered} Remembered
 * @typedef {import('./enclosure.js').EnclosureCare} EnclosureCare
 * @typedef {import('./paths.js').Placement & { biome?: string, name?: string | null, care?: EnclosureCare,
 *   equipment?: string[], upgrade?: number, joined?: number }} PlacedThing
 *   Enclosures carry their biome, name, care, equipment (ids, in the order bought) and habitat level 0–3. A part of
 *   a joined enclosure (PRD §5) carries `joined`, its head's id, and only its equipment: the head holds the shared
 *   care, name and level.
 * @typedef {{ food: Record<string, number>, medicine: Record<string, number> }} Store
 *   The storehouse: food portions and medicine doses.
 * @typedef {{
 *   version: number, seed: number, name: string,
 *   clock: import('./time.js').Clock,
 *   coins: number, stars: number,
 *   plots: number[],
 *   placements: PlacedThing[],
 *   animals: Animal[],
 *   remembered: Remembered[],
 *   store: Store,
 *   vetCalls: { animal: number, arrive: number }[],
 *   keeper: import('./keeper.js').Keeper,
 *   flags: Record<string, string | number | boolean>,
 *   nextId: number,
 * }} WorldState
 */

/**
 * A new zoo: the starting layout, a neglected sheep (dirty enclosure, empty feeder and water, low happiness and a
 * mild illness) and an empty enclosure next to it (PRD §3).
 * @param {{ seed: number, name?: string }} opts
 * @returns {WorldState}
 */
export function createWorld({ seed, name = DEFAULT_ZOO_NAME }) {
  const { placements, sheepEnclosure, nextId } = startingLayout(1);
  const clock = createClock();
  for (const p of placements) {
    if (p.kind !== 'enclosure') continue;
    const care = newCare();
    if (p.id === sheepEnclosure) {
      // Neglected: dirty, seven piles, empty feeder and water, murky water, a worn fence.
      Object.assign(care, { cleanliness: 12, poop: [1, 2, 3, 4, 5, 6, 7], nextPile: 8, water: 0, waterQuality: 30, fence: 45 });
    }
    Object.assign(p, { name: null, care, equipment: [...STARTING_EQUIPMENT], upgrade: 0 });
  }
  /** @type {WorldState} */
  const state = {
    version: SAVE_VERSION,
    seed: seed >>> 0,
    name,
    clock,
    coins: ECONOMY.startingCoins,
    stars: ECONOMY.startingStars,
    plots: startingPlots(),
    placements,
    animals: [],
    remembered: [],
    store: { food: { ...ECONOMY.startingFood }, medicine: { ...ECONOMY.startingMedicine } },
    vetCalls: [],
    keeper: startKeeper(placements),
    flags: { tutorial: 'active' },
    nextId,
  };
  // A three-year-old ewe with a mild cold, hungry, thirsty and unhappy.
  const sheep = createAnimal(state, {
    species: 'domestic-sheep',
    sex: 'female',
    enclosure: sheepEnclosure,
    bornMinute: clock.minute - 3 * DAYS_PER_YEAR * MINUTES_PER_DAY,
    origin: 'founder',
  });
  Object.assign(sheep.stats, { happiness: 22, health: 64, food: 8, water: 5 });
  sheep.illness = { id: 'cold', severity: 'mild', since: clock.minute, stageSince: clock.minute, visits: 0, needed: 0, nextCheck: null };
  return state;
}

/** Hands out the next id. */
export function newId(state) {
  return state.nextId++;
}

/** The save text. */
export const serialize = (state) => JSON.stringify(state);

/**
 * Loads a save. Fields missing from older saves get their defaults; objects one level down (`clock`, `flags`,
 * `keeper`, `store`) are merged too, and enclosures and animals from version 1 are brought up to date. Throws on text that isn't a Pawprint Park save, or a save from a newer version of the
 * game.
 * @param {string} text
 * @returns {WorldState}
 */
export function deserialize(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This save is damaged and cannot be read.');
  }
  if (!data || typeof data !== 'object' || typeof data.seed !== 'number' || typeof data.version !== 'number') {
    throw new Error('This is not a Pawprint Park save.');
  }
  if (data.version > SAVE_VERSION) throw new Error('This save comes from a newer version of the game.');
  const base = createWorld({ seed: data.seed, name: typeof data.name === 'string' ? data.name : DEFAULT_ZOO_NAME });
  /** @type {WorldState} */
  const state = { ...base, ...data };
  state.clock = { ...base.clock, ...data.clock };
  state.flags = { ...base.flags, ...data.flags };
  state.keeper = { ...base.keeper, ...data.keeper };
  state.store = { food: { ...(data.store?.food ?? base.store.food) }, medicine: { ...(data.store?.medicine ?? base.store.medicine) } };
  // Saves from before milestone 5 (version 1): bring enclosures and animals up to the current model.
  // A joined part whose head is gone (or isn't a head) stands on its own again.
  for (const p of state.placements) {
    if (p.joined == null) continue;
    const head = state.placements.find((q) => q.id === p.joined);
    if (!head || head.kind !== 'enclosure' || head.joined != null || head.biome !== p.biome) delete p.joined;
  }
  for (const p of state.placements) if (p.kind === 'enclosure') normalizeCare(p);
  for (const a of state.animals) normalizeAnimal(a);
  state.version = SAVE_VERSION;
  return state;
}
