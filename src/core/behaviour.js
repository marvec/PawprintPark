// What an animal is doing right now (PRD §6.9), from the simulation: asleep at night (nocturnal species by day),
// eating at the feeder just after a meal, drinking after a drink, and otherwise idling, wandering, grazing or playing,
// picked per quarter hour from a seeded hash so it is the same on every screen. The scene turns it into poses and
// walks.

import { NEEDS } from '../data/animals.js';
import { lifeStage } from './animals.js';
import { hashString } from './rng.js';
import { hourOf } from './time.js';

/** @typedef {{ pose: 'sleep' | 'eat' | 'drink' | 'walk' | 'idle' | 'play', at: 'feeder' | 'water' | 'wander' | 'toy' | null, slot: number }} Activity */

/** Whether the animal sleeps at this hour: diurnal ones at night, nocturnal ones through the day (PRD §2). */
export function asleepAt(a, minute) {
  const h = hourOf(minute);
  const lazy = a.traits?.includes('lazy') ? 1 : 0;
  if (NEEDS[a.species].nocturnal) return h >= 7 && h < 17 + lazy;
  return h >= 21 - lazy || h < 5 + lazy;
}

/**
 * @param {import('./animals.js').Animal} a
 * @returns {Activity}
 */
export function activityOf(a, minute, { hasToy = false } = {}) {
  const slot = Math.floor(minute / 15);
  const stage = lifeStage(a, minute);
  if (a.illness?.severity === 'critical' || asleepAt(a, minute)) return { pose: 'sleep', at: null, slot };
  if (stage === 'baby' && Math.floor(minute / 60) % 4 === 1) return { pose: 'sleep', at: null, slot };
  if (a.lastAte != null && minute - a.lastAte < 40) return { pose: 'eat', at: 'feeder', slot };
  if (a.lastDrank != null && minute - a.lastDrank < 20) return { pose: 'drink', at: 'water', slot };
  const r = (hashString(`${a.seed}:${slot}`) % 1000) / 1000;
  const playful = a.traits?.includes('playful') || stage === 'baby' || stage === 'juvenile';
  if (r < 0.32) return { pose: 'walk', at: 'wander', slot };
  if (r < 0.32 + (playful ? 0.2 : 0.08)) return { pose: 'play', at: hasToy ? 'toy' : 'wander', slot };
  if (r < 0.62 && NEEDS[a.species].food === 'hay') return { pose: 'eat', at: null, slot };
  return { pose: 'idle', at: null, slot };
}

/**
 * Where an animal likes to hang out in its enclosure (PRD §6.8), for the scene: shy ones keep to the back, away from
 * the path; curious and social ones come to the front, by the fence on the viewing side; the rest anywhere (null).
 * @returns {'front' | 'back' | null}
 */
export function hangoutOf(a) {
  const traits = a.traits ?? [];
  if (traits.includes('shy')) return 'back';
  if (traits.includes('curious') || traits.includes('social')) return 'front';
  return null;
}
