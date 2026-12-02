// XP and levels (PRD §12.1): the keeper's own chores earn small XP; births, new species, goals and awards earn more.
// Each level-up pays stars and unlocks species tiers, biomes, equipment, storehouse upgrades, the golf cart,
// facilities, decorations, landmarks and staff roles. Stars also come from the happy-zoo day and first births
// (PRD §11.1).

import { ECONOMY, xpToNext } from '../data/economy.js';
import { NEEDS } from '../data/animals.js';
import { SPECIES } from '../data/species.js';
import { EQUIPMENT } from '../data/animals.js';

export { xpToNext };

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));


/** Species that are built (they have a model and needs); the rest are "Coming soon" (PRD §8). */
export const isBuilt = (species) => !!NEEDS[species];

/** The level a species unlocks at: its tier's level, and its biome's (economy.md §5). */
export function speciesLevel(species) {
  const sp = SPECIES_BY_ID[species];
  if (!sp) return Infinity;
  return Math.max(ECONOMY.tierUnlock[sp.tier] ?? Infinity, ECONOMY.biomeUnlock[sp.biome] ?? 1);
}

export const biomeLevel = (biome) => ECONOMY.biomeUnlock[biome] ?? Infinity;
export const equipmentLevel = (id) => ECONOMY.equipmentUnlock[id] ?? 1;
export const facilityLevel = (id) => ECONOMY.facilityUnlock[id] ?? 1;
export const decorationLevel = (id) => ECONOMY.decorationUnlock[id] ?? 1;
export const landmarkLevel = (id) => ECONOMY.landmarks.find((l) => l.id === id)?.level ?? Infinity;
/** The level a facility, decoration or landmark unlocks at; holiday decorations are open to every level. */
export const pieceLevel = (id) =>
  id in ECONOMY.facilityUnlock ? facilityLevel(id) : id in ECONOMY.decorationUnlock ? decorationLevel(id) : id in ECONOMY.seasonal ? 1 : landmarkLevel(id);

/**
 * Whether something is unlocked at the zoo's level.
 * @param {'species' | 'biome' | 'equipment' | 'facility' | 'decoration' | 'landmark' | 'staff' | 'cart' | 'conservation'} kind
 */
export function isUnlocked(state, kind, id) {
  const level = state.level ?? 1;
  if (kind === 'species') return isBuilt(id) && speciesLevel(id) <= level;
  if (kind === 'biome') return biomeLevel(id) <= level;
  if (kind === 'equipment') return equipmentLevel(id) <= level;
  if (kind === 'facility') return facilityLevel(id) <= level;
  if (kind === 'decoration') return decorationLevel(id) <= level;
  if (kind === 'landmark') return landmarkLevel(id) <= level;
  if (kind === 'staff') return (ECONOMY.staffUnlock[id] ?? 1) <= level;
  if (kind === 'cart') return ECONOMY.cartUnlock <= level;
  if (kind === 'conservation') return ECONOMY.conservationUnlock <= level;
  return true;
}

/**
 * What a level unlocks, for the level-up card: biomes first, then built species, equipment, storehouse upgrades,
 * the golf cart, conservation, staff roles, better staff, facilities, decorations and landmarks.
 * @returns {{ kind: string, id: string }[]}
 */
export function unlocksAt(level) {
  const out = [];
  for (const [id, l] of Object.entries(ECONOMY.biomeUnlock)) if (l === level && level > 1) out.push({ kind: 'biome', id });
  for (const sp of SPECIES) if (isBuilt(sp.id) && speciesLevel(sp.id) === level && level > 1) out.push({ kind: 'species', id: sp.id });
  for (const id of EQUIPMENT) if (equipmentLevel(id) === level && level > 1) out.push({ kind: 'equipment', id });
  ECONOMY.storeUnlock.forEach((l, i) => {
    if (l === level) out.push({ kind: 'storehouse', id: String(i + 1) });
  });
  if (ECONOMY.cartUnlock === level) out.push({ kind: 'cart', id: 'cart' });
  if (ECONOMY.conservationUnlock === level) out.push({ kind: 'conservation', id: 'conservation' });
  for (const [id, l] of Object.entries(ECONOMY.staffUnlock)) if (l === level && level > 1) out.push({ kind: 'staff', id });
  // Staff upgrades (PRD §12.1): better candidates on the hiring list.
  for (const [q, l] of Object.entries(ECONOMY.staffQuality.unlock)) if (l === level && level > 1) out.push({ kind: 'staffQuality', id: q });
  for (const [id, l] of Object.entries(ECONOMY.facilityUnlock)) if (l === level && level > 1) out.push({ kind: 'facility', id });
  for (const [id, l] of Object.entries(ECONOMY.decorationUnlock)) if (l === level && level > 1) out.push({ kind: 'decoration', id });
  for (const l of ECONOMY.landmarks) if (l.level === level) out.push({ kind: 'landmark', id: l.id });
  return out;
}

/** Stars for reaching a level: 2, plus 1 per 10 levels. */
export const levelStars = (level) => ECONOMY.levelUpStars + ECONOMY.levelUpStarsPer10 * Math.floor(level / 10);

export const atCap = (state) => (state.level ?? 1) >= ECONOMY.levelCap;

/**
 * Adds XP; each level reached pays its stars and lists its unlocks. At the cap XP still counts but levels stop.
 * @returns {{ type: 'level', level: number, stars: number, unlocks: { kind: string, id: string }[] }[]}
 */
export function addXp(state, xp) {
  const events = [];
  if (!(xp > 0)) return events;
  state.xp = (state.xp ?? 0) + xp;
  state.level ??= 1;
  while (state.level < ECONOMY.levelCap && state.xp >= xpToNext(state.level)) {
    state.xp -= xpToNext(state.level);
    state.level++;
    const stars = levelStars(state.level);
    state.stars += stars;
    events.push({ type: 'level', level: state.level, stars, unlocks: unlocksAt(state.level) });
  }
  return events;
}

/** The zoo's progress record (counters for goals, achievements and awards). */
export function progressOf(state) {
  return (state.progress ??= newProgress());
}

export const newProgress = () => ({
  /** Species ever owned, and species ever bred. */
  owned: [],
  bred: [],
  /** Births per species, all time. */
  births: {},
  goals: [],
  goalSerial: 0,
  goalsDone: 0,
  /** Achievement id → the minute it was earned. */
  achievements: {},
  /** Awards won: { year, id, grade }. */
  awards: [],
  /** Conservation project id → times funded. */
  projects: {},
  transfers: 0,
  sold: 0,
  happyDays: 0,
  happyStreak: 0,
  bestVisitors: 0,
  /** Tips already shown. */
  tips: [],
  /** Reputation boosts that fade over a year (conservation, transfers): { minute, rep }. */
  boosts: [],
  /** This year so far, for the awards. */
  year: newYear(),
  /** The welfare inspector's visits, newest last (the last few). */
  inspections: [],
  /** Species photographed in photo mode (their gold mark, PRD §14), and the photos kept: { id, species, minute }. */
  photographed: [],
  photos: [],
  nextPhoto: 1,
});

/** This year's measures: for the awards, and the escapes and visitor incidents the inspector counts (PRD §13.3). */
export const newYear = () => ({ days: 0, happiness: 0, visitors: 0, cleanliness: 0, projects: 0, escapes: 0, incidents: 0 });

/**
 * A species arrives in the zoo: the first time it's owned earns 25 + 25 × tier XP (economy.md §5).
 * @returns {object[]} events
 */
export function noteSpecies(state, species) {
  const pr = progressOf(state);
  if (pr.owned.includes(species)) return [];
  pr.owned.push(species);
  const tier = SPECIES_BY_ID[species]?.tier ?? 1;
  const xp = ECONOMY.newSpeciesXp + ECONOMY.newSpeciesXpPerTier * tier;
  return [{ type: 'new-species', species, xp }, ...addXp(state, xp)];
}

/**
 * Rewards for what the simulation reports: births earn XP, a species' first birth earns stars.
 * @returns {object[]} more events
 */
export function rewardEvents(state, events) {
  const out = [];
  const pr = progressOf(state);
  for (const e of events) {
    if (e.type !== 'born') continue;
    const mother = state.animals.find((a) => a.id === e.mother) ?? state.animals.find((a) => a.id === e.babies[0]);
    const species = mother?.species;
    if (!species) continue;
    pr.births[species] = (pr.births[species] ?? 0) + e.babies.length;
    out.push({ type: 'xp', xp: ECONOMY.birthXp, why: 'birth' });
    out.push(...addXp(state, ECONOMY.birthXp));
    if (!pr.bred.includes(species)) {
      pr.bred.push(species);
      state.stars += ECONOMY.firstBirthStars;
      out.push({ type: 'first-birth', species, stars: ECONOMY.firstBirthStars });
    }
  }
  return out;
}
