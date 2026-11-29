// The world state: everything a save holds. It stores seeds and decisions; the map, the paths and every model are
// regenerated from them (CLAUDE.md). Plain JSON-safe data, so a save is JSON.stringify of it.
//
// Loading merges the save over a fresh default state, so fields added later get their defaults and old saves keep
// loading (handbook §8).

import { ECONOMY } from '../data/economy.js';
import { createAnimal, normalizeAnimal } from './animals.js';
import { newCare, normalizeCare, STARTING_EQUIPMENT } from './enclosure.js';
import { newLedger } from './ledger.js';
import { newProgress } from './progression.js';
import { newCrowd, normalizePrices } from './visitors.js';
import { startKeeper } from './keeper.js';
import { ENTRANCE, entranceSpot, startingLayout } from './layout.js';
import { startingPlots } from './plots.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, createClock } from './time.js';

/**
 * Version 2 (milestone 5) adds the animal model, enclosure care and equipment, the storehouse and the vet. Version 3
 * (milestone 6) adds the economy and progression: level, XP, reputation, prices, the loan, the books, the market,
 * goals, achievements, awards and the tutorial. Version 4 (milestone 8) adds staff, the hiring list, the crowd, the
 * stands' price, and the entrance's trophy shelf and conservation wall (the session adds them to older zoos). Version
 * 5 (milestone 8b) adds work areas (`areas`, and a person's `area`), a price per stand type and the attractions'
 * tickets (`prices.stands` and `prices.tickets` by kind; a version-4 save's one stands step goes to every type).
 */
export const SAVE_VERSION = 6;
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
 * @typedef {{ food: Record<string, number>, medicine: Record<string, number>, level?: number,
 *   spoil?: Record<string, number> }} Store
 *   The storehouse: food portions and medicine doses, its upgrade level, and the fraction of each food about to spoil.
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
 *   level: number, xp: number, reputation: number,
 *   prices: { entrance: number, stands: Record<string, number>, tickets: Record<string, number> },
 *   loan: number,
 *   inspection: number | null,
 *   ledger: import('./ledger.js').Ledger,
 *   market: { week: number, bought: string[] },
 *   progress: ReturnType<typeof newProgress>,
 *   tutorial: { sheep: number | null, enclosure: number | null, done: string[] },
 *   staff: import('./staff.js').Employee[],
 *   areas: import('./areas.js').Area[],
 *   hiring: { week: number, taken: string[] },
 *   crowd: import('./visitors.js').Crowd,
 *   work: { day: Record<string, number>, last: Record<string, number> },
 * }} WorldState
 *   `level` and `xp` are the keeper's (XP toward the next level); `prices` holds the slider steps (0–4, 2 is fair):
 *   the entrance fee's, each stand type's and each attraction's tickets; `inspection` the last inspection's grade (M9). `flags.tutorial` is `active`, `done` or
 *   `skipped`; `flags.feeSet` records that the fee was set.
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
    level: 1,
    xp: 0,
    reputation: ECONOMY.startingReputation,
    prices: normalizePrices(),
    loan: 0,
    inspection: null,
    ledger: newLedger(),
    market: { week: 0, bought: [] },
    progress: newProgress(),
    tutorial: { sheep: null, enclosure: sheepEnclosure, done: [] },
    staff: [],
    areas: [],
    hiring: { week: -1, taken: [] },
    crowd: newCrowd(),
    work: { day: {}, last: {} },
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
  state.tutorial.sheep = sheep.id;
  state.progress.owned.push('domestic-sheep');
  for (const e of ENTRANCE) state.placements.push({ id: newId(state), kind: e.kind, ...entranceSpot(e.kind) });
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
 * `keeper`, `store`, `prices`, `ledger`, `market`, `progress`, `crowd`, `work`, `hiring`) are merged too, and
 * enclosures and animals from version 1 are brought up to date. Throws on text that isn't a Pawprint Park save, or a
 * save from a newer version of the game.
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
  state.store = { ...base.store, ...data.store, food: { ...(data.store?.food ?? base.store.food) }, medicine: { ...(data.store?.medicine ?? base.store.medicine) } };
  state.prices = normalizePrices({ ...base.prices, ...data.prices });
  state.ledger = { ...base.ledger, ...data.ledger };
  state.market = { ...base.market, ...data.market };
  state.progress = { ...base.progress, ...data.progress, year: { ...base.progress.year, ...data.progress?.year } };
  state.crowd = { ...base.crowd, ...data.crowd };
  state.work = { ...base.work, ...data.work };
  state.hiring = { ...base.hiring, ...data.hiring };
  // Saves from before milestone 6 (version 2): the species already there count as owned (no XP for them again), and
  // the tutorial's sheep is found again (tutorialOf in goals.js).
  if (data.version < 3) {
    state.progress.owned = [...new Set(state.animals.map((a) => a.species))];
    state.progress.bred = [...new Set(state.animals.filter((a) => a.origin === 'born').map((a) => a.species))];
    delete state.tutorial;
  }
  // Saves from before milestone 5 (version 1): bring enclosures and animals up to the current model.
  // A joined part whose head is gone (or isn't a head) stands on its own again.
  for (const p of state.placements) {
    if (p.joined == null) continue;
    const head = state.placements.find((q) => q.id === p.joined);
    if (!head || head.kind !== 'enclosure' || head.joined != null || head.biome !== p.biome) delete p.joined;
  }
  for (const p of state.placements) if (p.kind === 'enclosure') normalizeCare(p);
  for (const a of state.animals) normalizeAnimal(a);
  // Work areas (version 5): a person in an area that isn't there works in the whole zoo.
  state.areas = Array.isArray(data.areas) ? data.areas : [];
  for (const m of state.staff ?? []) if (m.area != null && !state.areas.some((a) => a.id === m.area)) m.area = null;
  state.version = SAVE_VERSION;
  return state;
}
