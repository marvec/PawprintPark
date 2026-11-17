// Breeding and the life cycle (PRD §6.6). An adult male and female of the same species in the same enclosure, both
// happy enough and both allowed to breed, have a chance to mate each day. Pregnancy (or incubation) and litter sizes
// follow the species' biology, scaled to the calendar. Babies record their parents; babies of close relatives start
// frailer.

import { CARE, NEEDS } from '../data/animals.js';
import { createAnimal, gameDays, lifeStage, related, suggestName } from './animals.js';
import { MINUTES_PER_DAY } from './time.js';

/** Days of pregnancy or incubation in game time. */
export const gestationDays = (species) => Math.max(1, Math.round(gameDays(NEEDS[species].gestation) * 10) / 10);

/** Whether an animal could mate today (PRD §6.6). */
export function canBreed(a, minute) {
  if (!a.breeding || a.pregnancy || minute < (a.restUntil ?? 0)) return false;
  if (lifeStage(a, minute) !== 'adult') return false;
  if (a.illness && a.illness.severity !== 'mild') return false;
  return a.stats.happiness >= CARE.breedHappiness;
}

/** The males that could father this female's young right now. */
export function partnersFor(state, female, minute) {
  return state.animals.filter((m) => m.sex === 'male' && m.species === female.species && m.enclosure === female.enclosure && canBreed(m, minute));
}

/**
 * A day's chance of mating for one female. Unrelated partners come first; related ones only when there's no other.
 * @returns {null | { type: 'mated', animal: number, mate: number, due: number, litter: number, related: boolean }}
 */
export function tryMating(state, female, rng, minute) {
  if (female.sex !== 'female' || !canBreed(female, minute)) return null;
  const all = partnersFor(state, female, minute);
  if (!all.length || rng.next() >= CARE.breedChance) return null;
  const fresh = all.filter((m) => !related(female, m));
  const father = rng.pick(fresh.length ? fresh : all);
  const [lo, hi] = NEEDS[female.species].litter;
  const litter = rng.int(lo, hi);
  const due = minute + Math.round(gestationDays(female.species) * MINUTES_PER_DAY);
  female.pregnancy = { father: father.id, due, litter };
  female.mate = father.id;
  father.mate = female.id;
  return { type: 'mated', animal: female.id, mate: father.id, due, litter, related: related(female, father) };
}

/**
 * Gives birth when a pregnancy is due: the litter joins the enclosure with suggested names (the game asks the player
 * to name the first one).
 * @returns {null | { type: 'born', mother: number, father: number, babies: number[], inbred: boolean }}
 */
export function birthIfDue(state, mother, rng, minute) {
  const preg = mother.pregnancy;
  if (!preg || minute < preg.due) return null;
  const father = state.animals.find((a) => a.id === preg.father) ?? state.remembered?.find((r) => r.id === preg.father) ?? null;
  const inbred = related(mother, father);
  const babies = [];
  for (let i = 0; i < preg.litter; i++) {
    const baby = createAnimal(state, {
      species: mother.species,
      sex: rng.next() < 0.5 ? 'female' : 'male',
      enclosure: mother.enclosure,
      bornMinute: minute,
      parents: [mother.id, preg.father],
      origin: 'born',
      inbred,
    });
    baby.name = suggestName(state, `baby:${baby.id}`);
    baby.stats.food = 90;
    baby.stats.water = 90;
    babies.push(baby.id);
  }
  mother.pregnancy = null;
  mother.restUntil = minute + CARE.breedRestDays * MINUTES_PER_DAY;
  return { type: 'born', mother: mother.id, father: preg.father, babies, inbred };
}

/** Close relatives this animal could breed with in its enclosure, for the details panel's warning (PRD §6.6). */
export const relativesNearby = (state, a) =>
  state.animals.filter((b) => b.species === a.species && b.sex !== a.sex && b.enclosure === a.enclosure && related(a, b));
