// The care simulation (PRD §5, §6): every in-game hour animals get hungry and thirsty, eat from the feeders and drink
// from the water points, poop, fall ill, heal, get happier or sadder, give birth and sometimes die; enclosures get
// dirtier and their water murkier. Every in-game day fences wear, mild illnesses may clear up, animals may mate,
// overfeeding and old age catch up. Deterministic: each animal and enclosure draws from its own seeded stream per
// hour, so the order of the lists never changes the outcome.

import { CARE, ILLNESSES, NEEDS } from '../data/animals.js';
import { lifeStage, compatibility, ageYears } from './animals.js';
import { birthIfDue, tryMating } from './breeding.js';
import { fallIll, fatal, healDaily, vetVisit, worsenHourly } from './illness.js';
import { tranquilliserArrives } from './escapes.js';
import { feltTemperature, happinessTarget, placementOf } from './needs.js';
import { kitOf, wearsKit } from './enclosure.js';
import { createRng, hashString } from './rng.js';
import { MINUTES_PER_HOUR } from './time.js';

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

/** A seeded stream for one thing at one moment. */
const rngFor = (state, what, id, when) => createRng(hashString(`${state.seed}:${what}:${id}:${when}`));

/** The enclosures, in the state's order; a joined enclosure once, by its head. */
export const enclosuresOf = (state) => state.placements.filter((p) => p.kind === 'enclosure' && p.joined == null);

/** Portions of each food the residents need per day, e.g. { hay: 4, meat: 3 }. */
export function dailyNeed(state, p) {
  const need = {};
  for (const a of state.animals) {
    if (a.enclosure !== p.id) continue;
    const n = NEEDS[a.species];
    need[n.food] = (need[n.food] ?? 0) + n.portions;
  }
  return need;
}

/** Feeders count, water points count (at least the one every enclosure has), in all its parts. */
export const feederCount = (state, p) => Math.max(1, kitOf(state, p).filter((e) => e === 'feeder').length);
export const waterCount = (state, p) => Math.max(1, kitOf(state, p).filter((e) => e === 'water').length);

/**
 * The feeders against today's need, per food: what the feeder label shows ("3/4", PRD §6.4), and whether the food
 * is fresh, stale or rotten.
 * @returns {{ food: string, have: number, need: number }[]}
 */
export function feederStatus(state, p) {
  const need = dailyNeed(state, p);
  const foods = new Set([...Object.keys(need), ...Object.keys(p.care.feeder).filter((f) => p.care.feeder[f] > 0)]);
  return [...foods].map((food) => ({ food, have: p.care.feeder[food] ?? 0, need: need[food] ?? 0 }));
}

/** @returns {'fresh' | 'stale' | 'rotten' | null} null when the feeders are empty */
export function freshness(care, minute) {
  if (care.fedAt == null) return null;
  const hours = (minute - care.fedAt) / MINUTES_PER_HOUR;
  return hours >= CARE.rottenHours ? 'rotten' : hours >= CARE.staleHours ? 'stale' : 'fresh';
}

const feederEmpty = (care) => !Object.values(care.feeder).some((n) => n > 0);

/**
 * An animal dies (PRD §6.7): it leaves the zoo and joins the Remembered list.
 * @param {'old-age' | 'illness' | 'fight' | 'neglect'} cause
 */
export function die(state, a, cause, minute) {
  state.animals = state.animals.filter((b) => b !== a);
  state.vetCalls = state.vetCalls.filter((c) => c.animal !== a.id);
  const record = { id: a.id, name: a.name, species: a.species, sex: a.sex, bornMinute: a.bornMinute, died: minute, cause, enclosure: a.enclosure, parents: a.parents };
  state.remembered.push(record);
  return { type: 'died', animal: a.id, name: a.name, species: a.species, cause, preventable: cause !== 'old-age', enclosure: a.enclosure };
}

/**
 * One in-game hour. `hour` is the absolute hour index that just began.
 * @param {import('./state.js').WorldState} state
 * @returns {object[]} events, in order
 */
export function tickHour(state, hour) {
  const minute = hour * MINUTES_PER_HOUR;
  const events = [];
  const gentle = tutorialGentle(state);

  // The vet arrives.
  for (const call of [...state.vetCalls]) {
    if (call.arrive > minute) continue;
    state.vetCalls = state.vetCalls.filter((c) => c !== call);
    const a = state.animals.find((b) => b.id === call.animal);
    // Called with a tranquilliser for an animal on the loose (PRD §13.2), or for an illness.
    if (a) events.push(call.kind === 'tranquilliser' ? tranquilliserArrives(state, a, minute) : vetVisit(a, minute));
  }

  // Enclosures: poop, dirt, murkier water.
  for (const p of enclosuresOf(state)) {
    const care = p.care;
    // Animals on the loose (escapes.js) make no mess at home.
    const residents = state.animals.filter((a) => a.enclosure === p.id && !a.escape);
    let size = 0;
    for (const a of residents) {
      const n = NEEDS[a.species];
      size += n.size;
      const rng = rngFor(state, 'poop', a.id, hour);
      if (rng.next() < 1 / CARE.poopHours[n.size] && care.poop.length < CARE.maxPiles) care.poop.push(care.nextPile++);
    }
    care.cleanliness = clamp(care.cleanliness - CARE.dirtPerAnimal * size - CARE.dirtPerPile * care.poop.length);
    if (residents.length) care.waterQuality = clamp(care.waterQuality - CARE.waterDirtPerHour - CARE.waterDirtPerPile * care.poop.length);
  }

  // Animals.
  for (const a of [...state.animals]) {
    if (!state.animals.includes(a)) continue;
    const p = placementOf(state, a.enclosure);
    if (!p) continue;
    const n = NEEDS[a.species];
    const care = p.care;
    const rng = rngFor(state, 'animal', a.id, hour);
    const traits = a.traits ?? [];
    const stage = lifeStage(a, minute);
    const s = a.stats;

    // Hunger and thirst.
    s.food = clamp(s.food - CARE.hungerPerHour * (traits.includes('greedy') ? CARE.greedy : 1) * (stage === 'baby' ? 0.7 : 1));
    s.water = clamp(s.water - CARE.thirstPerHour * (stage === 'baby' ? 0.7 : 1));

    // Eating: when hungry, or earlier when the feeder is overflowing or the animal is greedy.
    const have = care.feeder[n.food] ?? 0;
    const need = dailyNeed(state, p)[n.food] ?? n.portions;
    const tempting = have > need * CARE.overfedShare;
    // An animal on the loose finds nothing to eat or drink.
    if (!a.escape && have > 0 && s.food < (tempting ? CARE.snackBelow : CARE.eatBelow)) {
      const fresh = freshness(care, minute);
      care.feeder[n.food] = have - 1;
      if (feederEmpty(care)) care.fedAt = null;
      // Eating while not hungry (an overflowing feeder, a greedy animal) is a snack; snacks every day overfeed. A
      // small eater's portion fills it up whenever it eats, so counting every portion would overfeed it for nothing.
      if (s.food >= CARE.eatBelow) a.ate++;
      s.food = clamp(s.food + 100 / n.portions);
      a.lastAte = minute;
      if (fresh === 'rotten' && rng.next() < CARE.rottenIllness) push(events, fallIll(a, 'food-poisoning', minute));
      else if (fresh === 'stale') s.happiness = clamp(s.happiness - 2);
    }

    // Drinking.
    if (!a.escape && s.water < CARE.drinkBelow && care.water > 0) {
      care.water = clamp(care.water - CARE.troughPerDrink / waterCount(state, p));
      care.waterQuality = clamp(care.waterQuality - CARE.waterDirtPerDrink);
      s.water = clamp(s.water + CARE.drink);
      a.lastDrank = minute;
      if (care.waterQuality < CARE.dirtyWaterBelow && rng.next() < CARE.dirtyWaterIllness * (1 - care.waterQuality / CARE.dirtyWaterBelow)) push(events, fallIll(a, 'stomach-bug', minute));
    }

    // Dirt brings parasites and infections (PRD §5: low cleanliness raises disease risk).
    if (!a.illness && care.cleanliness < CARE.dirtyBelow && rng.next() < CARE.dirtIllness * (1 - care.cleanliness / CARE.dirtyBelow)) {
      push(events, fallIll(a, rng.next() < 0.5 ? 'parasites' : 'infection', minute));
    }

    // Too hot or too cold for too long.
    const t = feltTemperature(state, p, a.species, minute);
    if (!a.illness && Math.abs(t.off) > CARE.extremeDegrees && rng.next() < CARE.extremeIllness) push(events, fallIll(a, t.off > 0 ? 'heatstroke' : 'frostbite', minute));

    // Illness: it may worsen, and it costs health; otherwise health comes back.
    if (a.illness) {
      if (!gentle) push(events, worsenHourly(a, rng, minute));
      s.health = clamp(s.health - CARE.illnessDamage[a.illness.severity]);
    } else if (s.food > 30 && s.water > 30) {
      s.health = clamp(s.health + CARE.healPerHour, 0, a.inbred ? 100 - CARE.inbredHealth / 2 : 100);
    }
    if (s.food === 0) s.health = clamp(s.health - CARE.starving);
    if (s.water === 0) s.health = clamp(s.health - CARE.parched);
    if (stage === 'elderly') s.health = clamp(s.health - 0.05);

    // Happiness heads for its target.
    const target = happinessTarget(state, a, minute);
    s.happiness = clamp(s.happiness + Math.max(-CARE.happinessStep, Math.min(CARE.happinessStep, target - s.happiness)));

    if (gentle) s.health = Math.max(s.health, CARE.tutorialHealth);
    // Death: health gone, or critical for too long.
    if (s.health <= 0 || fatal(a.illness, minute)) {
      const cause = a.illness ? 'illness' : s.food === 0 || s.water === 0 ? 'neglect' : stage === 'elderly' ? 'old-age' : 'illness';
      events.push(die(state, a, cause, minute));
      continue;
    }

    // Birth.
    push(events, birthIfDue(state, a, rng, minute));
  }

  // Fights between species that must never share (PRD §6.7): the smaller one is hurt, or killed if already weak.
  for (const p of enclosuresOf(state)) {
    // Animals on the loose aren't there to fight.
    const residents = state.animals.filter((a) => a.enclosure === p.id && !a.escape);
    if (residents.length < 2) continue;
    const pairs = [];
    for (let i = 0; i < residents.length; i++) {
      for (let j = i + 1; j < residents.length; j++) if (compatibility(residents[i].species, residents[j].species) === 'never') pairs.push([residents[i], residents[j]]);
    }
    if (!pairs.length) continue;
    const rng = rngFor(state, 'fight', p.id, hour);
    if (rng.next() >= CARE.fightChance) continue;
    const [x, y] = rng.pick(pairs);
    const strength = (b) => NEEDS[b.species].size + (NEEDS[b.species].predator ? 1.5 : 0) + b.stats.health / 100;
    const loser = strength(x) < strength(y) ? x : y;
    const winner = loser === x ? y : x;
    events.push({ type: 'fight', enclosure: p.id, animal: loser.id, with: winner.id });
    if (loser.stats.health < 35) events.push(die(state, loser, 'fight', minute));
    else {
      loser.stats.health = clamp(loser.stats.health - 25);
      if (!loser.illness) push(events, fallIll(loser, 'injury', minute, 'serious'));
    }
  }
  return events;
}

/**
 * One in-game day (`day` is the day index that just began, at midnight).
 * @returns {object[]} events
 */
export function tickDay(state, day) {
  const minute = day * 24 * MINUTES_PER_HOUR;
  const events = [];

  // Fences wear, faster with big animals; a worn one can break (PRD §5).
  for (const p of enclosuresOf(state)) {
    const care = p.care;
    if (care.broken) continue;
    const size = state.animals.reduce((s, a) => s + (a.enclosure === p.id ? NEEDS[a.species].size : 0), 0);
    care.fence = clamp(care.fence - CARE.fenceWearPerDay - CARE.fenceWearPerSize * size);
    const rng = rngFor(state, 'fence', p.id, day);
    if (care.fence < CARE.breakBelow && rng.next() < CARE.breakChance) {
      care.broken = true;
      care.fence = 0;
      events.push({ type: 'fence-broke', enclosure: p.id });
    }
  }

  // Equipment wears with use (PRD §9): toys, frames, shelters and the like, faster with big animals.
  for (const p of enclosuresOf(state)) {
    const size = state.animals.reduce((s, a) => s + (a.enclosure === p.id && !a.escape ? NEEDS[a.species].size : 0), 0);
    if (!size || !wearsKit(state, p)) continue;
    p.care.kit = clamp((p.care.kit ?? 100) - CARE.kitWearPerDay - CARE.kitWearPerSize * size);
  }

  for (const a of [...state.animals]) {
    if (!state.animals.includes(a)) continue;
    const n = NEEDS[a.species];
    const rng = rngFor(state, 'day', a.id, day);
    // Overfeeding: eating well above the need for several days running.
    a.overfed = a.ate >= Math.max(1, n.portions * CARE.snackShare) ? a.overfed + 1 : 0;
    a.ate = 0;
    if (!a.illness && a.overfed >= CARE.overfedDays && rng.next() < CARE.overfedIllness) push(events, fallIll(a, 'overfeeding', minute));
    push(events, healDaily(a, rng, minute));
    // Now and then, for no reason at all.
    if (!a.illness && rng.next() < CARE.randomIllness) push(events, fallIll(a, rng.pick(['cold', 'parasites', 'dental', 'infection']), minute));
    // A cold from a chilly enclosure.
    const p = placementOf(state, a.enclosure);
    if (p && !a.illness && feltTemperature(state, p, a.species, minute).off < -2 && rng.next() < 0.15) push(events, fallIll(a, 'cold', minute));
    // Old age.
    const stage = lifeStage(a, minute);
    if (stage === 'elderly' && !a.illness && rng.next() < CARE.oldIllness) push(events, fallIll(a, rng.next() < 0.5 ? 'arthritis' : 'dental', minute));
    if (ageYears(a, minute) >= n.lifespan && rng.next() < CARE.oldDeath) {
      events.push(die(state, a, 'old-age', minute));
      continue;
    }
    // Mating.
    push(events, tryMating(state, a, rng, minute));
  }
  return events;
}

/**
 * While the tutorial runs, nobody dies and illnesses don't get worse, so a new player can't lose the neglected sheep
 * while learning (PRD §15.1).
 */
export const tutorialGentle = (state) => state.flags?.tutorial === 'active';

function push(list, e) {
  if (e) list.push(e);
}

/** Every illness id the simulation can cause, for tests and the strings table. */
export const CAUSED = Object.keys(ILLNESSES);
