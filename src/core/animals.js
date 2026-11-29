// Animals (PRD §6): creating them, their age and life stage, personality, family and which species get along. The
// care simulation that changes their stats is in care.js; their needs and happiness in needs.js.

import { ANIMAL_NAMES, CARE, NEEDS, TRAITS } from '../data/animals.js';
import { SPECIES, SPECIES_BY_ID } from '../data/species.js';
import { createRng, hashString } from './rng.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from './time.js';

/**
 * @typedef {{ id: string, severity: 'mild' | 'serious' | 'critical', since: number, stageSince: number,
 *   visits: number, needed: number, nextCheck: number | null }} Illness
 *   `visits` the vet has made of `needed`; `nextCheck`: when the vet must look again (serious cases).
 * @typedef {{ illness: string, severity: string, minute: number, outcome: 'treated' | 'vet' | 'recovered' }} HistoryEntry
 * @typedef {{
 *   id: number, species: string, sex: 'male' | 'female', name: string | null, seed: number, enclosure: number,
 *   bornMinute: number, stats: { happiness: number, health: number, food: number, water: number },
 *   illness: Illness | null, history: HistoryEntry[], traits: string[], breeding: boolean,
 *   pregnancy: null | { father: number, due: number, litter: number }, parents: null | [number, number],
 *   origin: 'founder' | 'market' | 'born', care: { pet: number | null, brush: number | null, treat: number | null },
 *   ate: number, overfed: number, lastAte: number | null, lastDrank: number | null, restUntil: number,
 *   inbred: boolean, mate: number | null,
 * }} Animal
 *   - `stats` run 0–100 with 100 full and good (`food` and `water` are the hunger and thirst bars);
 *   - `ate` counts portions eaten today, `overfed` days in a row of eating too much;
 *   - `care` holds when the keeper last petted, brushed or gave a treat;
 *   - `restUntil`: no mating before this minute (after a birth).
 * @typedef {{ id: number, name: string | null, species: string, sex: string, bornMinute: number, died: number,
 *   cause: 'old-age' | 'illness' | 'fight' | 'neglect', enclosure: number, parents: null | [number, number] }} Remembered
 */

export const needsOf = (species) => NEEDS[species];
export const tierOf = (species) => SPECIES_BY_ID[species]?.tier ?? 1;

/** Age in in-game days and in years (one in-game year is 84 days). */
export const ageDays = (a, minute) => Math.max(0, (minute - a.bornMinute) / MINUTES_PER_DAY);
export const ageYears = (a, minute) => ageDays(a, minute) / DAYS_PER_YEAR;

/** Days an in-game span stands for, from real days (one in-game month stands for a real month of ~30.4 days). */
export const gameDays = (realDays) => (realDays / 365) * DAYS_PER_YEAR;

/**
 * The life stage (PRD §6.3): baby for the first third or so of the time to maturity, juvenile until mature, elderly
 * in the last fifth of the lifespan.
 * @returns {'baby' | 'juvenile' | 'adult' | 'elderly'}
 */
export function lifeStage(a, minute) {
  const n = NEEDS[a.species];
  const y = ageYears(a, minute);
  if (y < n.maturity * CARE.babyUntil) return 'baby';
  if (y < n.maturity) return 'juvenile';
  if (y >= n.lifespan * CARE.elderlyFrom) return 'elderly';
  return 'adult';
}

/** One or two traits that don't contradict each other. */
export function rollTraits(rng) {
  const first = rng.pick(TRAITS);
  if (rng.next() < 0.5) return [first];
  const clash = { shy: 'social', social: 'shy', lazy: 'playful', playful: 'lazy' };
  const rest = TRAITS.filter((t) => t !== first && t !== clash[first]);
  return [first, rng.pick(rest)];
}

/** A name nobody living in the zoo has yet, picked from a seeded list. */
export function suggestName(state, salt) {
  const used = new Set(state.animals.map((a) => a.name));
  const rng = createRng(hashString(`${state.seed}:name:${salt}`));
  const start = rng.int(0, ANIMAL_NAMES.length - 1);
  for (let i = 0; i < ANIMAL_NAMES.length; i++) {
    const n = ANIMAL_NAMES[(start + i) % ANIMAL_NAMES.length];
    if (!used.has(n)) return n;
  }
  return ANIMAL_NAMES[start];
}

/**
 * Makes an animal and adds it to the zoo. Its look comes from its seed; its traits from the zoo's seed and its id.
 * @param {import('./state.js').WorldState} state
 * @param {{ species: string, sex: 'male' | 'female', enclosure: number, bornMinute: number, name?: string | null,
 *   parents?: null | [number, number], origin?: Animal['origin'], inbred?: boolean }} o
 * @returns {Animal}
 */
export function createAnimal(state, o) {
  const id = state.nextId++;
  const rng = createRng(hashString(`${state.seed >>> 0}:traits:${id}`));
  const inbred = !!o.inbred;
  /** @type {Animal} */
  const a = {
    id,
    species: o.species,
    sex: o.sex,
    name: o.name ?? null,
    seed: hashString(`${state.seed >>> 0}:animal:${id}`),
    enclosure: o.enclosure,
    bornMinute: o.bornMinute,
    stats: { happiness: 70, health: inbred ? 100 - CARE.inbredHealth : 100, food: 80, water: 80 },
    illness: null,
    history: [],
    traits: rollTraits(rng),
    breeding: true,
    pregnancy: null,
    parents: o.parents ?? null,
    origin: o.origin ?? 'market',
    care: { pet: null, brush: null, treat: null },
    ate: 0,
    overfed: 0,
    lastAte: null,
    lastDrank: null,
    restUntil: 0,
    inbred,
    mate: null,
    escape: null,
  };
  state.animals.push(a);
  return a;
}

/** Fills in fields an animal from an older save lacks. */
export function normalizeAnimal(a) {
  const base = {
    history: [],
    traits: rollTraits(createRng(hashString(`traits:${a.seed}`))),
    breeding: true,
    pregnancy: null,
    parents: null,
    origin: 'founder',
    care: { pet: null, brush: null, treat: null },
    ate: 0,
    overfed: 0,
    lastAte: null,
    lastDrank: null,
    restUntil: 0,
    inbred: false,
    mate: null,
    escape: null,
  };
  for (const [k, v] of Object.entries(base)) if (a[k] === undefined) a[k] = v;
  if (a.illness && a.illness.since === undefined) a.illness = { visits: 0, needed: 0, nextCheck: null, since: a.bornMinute, stageSince: a.bornMinute, ...a.illness };
  return a;
}

/** The animal with this id, living or remembered. */
export const findAnimal = (state, id) => state.animals.find((a) => a.id === id) ?? state.remembered?.find((r) => r.id === id) ?? null;

/** Parent and child, or siblings (sharing a parent): breeding them harms the babies (PRD §6.6). */
export function related(a, b) {
  if (!a || !b) return false;
  if (a.parents?.includes(b.id) || b.parents?.includes(a.id)) return true;
  return !!(a.parents && b.parents && a.parents.some((p) => b.parents.includes(p)));
}

/**
 * The family around an animal: its parents, mate, siblings and children (living or remembered), for the family
 * tree.
 */
export function familyOf(state, a) {
  const all = [...state.animals, ...(state.remembered ?? [])];
  const [mother, father] = a.parents ?? [null, null];
  return {
    mother: mother == null ? null : findAnimal(state, mother),
    father: father == null ? null : findAnimal(state, father),
    mate: a.mate == null ? null : findAnimal(state, a.mate),
    siblings: all.filter((b) => b.id !== a.id && a.parents && b.parents && b.parents.some((p) => a.parents.includes(p))),
    children: all.filter((b) => b.parents?.includes(a.id)),
  };
}

/**
 * Whether two species can share an enclosure (PRD §6.3; the full rules are an open question in PRD §21). The same
 * species always can. Predators never share with another species. Other species from the same biome are good
 * together; from different biomes they are neutral.
 * @returns {'good' | 'neutral' | 'never'}
 */
export function compatibility(a, b) {
  if (a === b) return 'good';
  const na = NEEDS[a];
  const nb = NEEDS[b];
  if (!na || !nb) return 'neutral';
  if (na.predator || nb.predator) return 'never';
  return SPECIES_BY_ID[a].biome === SPECIES_BY_ID[b].biome ? 'good' : 'neutral';
}

/** The v1 species sorted by how well they get along with this one. */
export function compatibilityLists(species) {
  const out = { good: [], neutral: [], never: [] };
  for (const s of SPECIES) if (s.v1 && s.id !== species) out[compatibility(species, s.id)].push(s.id);
  return out;
}
