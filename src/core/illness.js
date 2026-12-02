// Illness and the vet (PRD §6.5). Each illness is mild, serious or critical. Mild cases take over-the-counter
// medicine from the storehouse, given by the keeper. Serious and critical ones need a vet: an external call-out costs
// coins and arrives a few hours later, and serious cases need more than one visit, with a check due in between.
// Critical for too long is fatal (death is handled in care.js).

import { CARE, ILLNESSES } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { spend } from './ledger.js';
import { tierOf } from './animals.js';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from './time.js';

export const SEVERITIES = /** @type {const} */ (['mild', 'serious', 'critical']);

/**
 * Makes an animal ill, unless it already is. Returns the event, or null.
 * @param {import('./animals.js').Animal} a
 */
export function fallIll(a, id, minute, severity = 'mild') {
  if (a.illness || !ILLNESSES[id]) return null;
  a.illness = { id, severity, since: minute, stageSince: minute, visits: 0, needed: 0, nextCheck: null };
  return { type: 'ill', animal: a.id, illness: id, severity };
}

/** Whether the vet has the case in hand: a check is booked and not more than a day overdue. */
export const underVetCare = (ill, minute) => ill.nextCheck != null && minute < ill.nextCheck + MINUTES_PER_DAY;

/**
 * One hour of an illness: it may get worse unless the vet has it in hand. Returns an event when it does.
 * @param {{ next(): number }} rng
 */
export function worsenHourly(a, rng, minute) {
  const ill = a.illness;
  if (!ill || ill.severity === 'critical' || underVetCare(ill, minute)) return null;
  const def = ILLNESSES[ill.id];
  if (rng.next() >= 1 / (def.worsen * 24)) return null;
  ill.severity = SEVERITIES[SEVERITIES.indexOf(ill.severity) + 1];
  ill.stageSince = minute;
  return { type: 'worse', animal: a.id, illness: ill.id, severity: ill.severity };
}

/** Whether a critical case has gone on too long without the vet. */
export const fatal = (ill, minute) => ill?.severity === 'critical' && !underVetCare(ill, minute) && minute - ill.stageSince >= CARE.criticalDays * MINUTES_PER_DAY;

function cure(a, minute, outcome) {
  a.history.push({ illness: a.illness.id, severity: a.illness.severity, minute, outcome });
  if (a.history.length > CARE.historyKept) a.history.splice(0, a.history.length - CARE.historyKept);
  a.illness = null;
}

/** A mild case clearing up by itself (some illnesses do, PRD §6.5). */
export function healDaily(a, rng, minute) {
  const ill = a.illness;
  if (!ill || ill.severity !== 'mild' || underVetCare(ill, minute)) return null;
  if (rng.next() >= ILLNESSES[ill.id].heal) return null;
  const id = ill.id;
  cure(a, minute, 'recovered');
  return { type: 'recovered', animal: a.id, illness: id };
}

/** The over-the-counter medicine for an illness. */
export const medicineFor = (illnessId) => ILLNESSES[illnessId]?.medicine ?? null;

/**
 * Whether the keeper can treat an animal with medicine: only mild cases, and only with a dose in the storehouse.
 * @returns {{ ok: true, medicine: string } | { ok: false, reason: 'well' | 'vet' | 'no-medicine', medicine?: string }}
 */
export function canMedicate(state, a) {
  if (!a.illness) return { ok: false, reason: 'well' };
  const medicine = medicineFor(a.illness.id);
  if (a.illness.severity !== 'mild') return { ok: false, reason: 'vet', medicine };
  if (!(state.store.medicine[medicine] > 0)) return { ok: false, reason: 'no-medicine', medicine };
  return { ok: true, medicine };
}

/** Gives medicine: uses a dose and cures a mild case. */
export function medicate(state, a, minute) {
  const can = canMedicate(state, a);
  if (!can.ok) return can;
  state.store.medicine[can.medicine]--;
  const illness = a.illness.id;
  cure(a, minute, 'treated');
  return { ok: true, medicine: can.medicine, illness };
}

/** What an external vet visit costs for this species (economy.md §3.4). */
export const vetCost = (species) => ECONOMY.vetBase + ECONOMY.vetPerTier * tierOf(species);

/**
 * Whether the vet can be called out for an animal.
 * @returns {{ ok: true, cost: number } | { ok: false, reason: 'well' | 'called' | 'coins', cost: number }}
 */
export function canCallVet(state, a) {
  const cost = vetCost(a.species);
  if (!a.illness) return { ok: false, reason: 'well', cost };
  if ((state.vetCalls ?? []).some((c) => c.animal === a.id && c.kind !== 'tranquilliser')) return { ok: false, reason: 'called', cost };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  return { ok: true, cost };
}

/** Calls the vet out: pays now, and the vet arrives `vetDelayHours` later. */
export function callVet(state, a, minute) {
  const can = canCallVet(state, a);
  if (!can.ok) return can;
  spend(state, 'vet', can.cost);
  const arrive = minute + ECONOMY.vetDelayHours * MINUTES_PER_HOUR;
  state.vetCalls.push({ animal: a.id, arrive });
  return { ok: true, cost: can.cost, arrive };
}

/**
 * The vet's visit: a critical case becomes serious; each visit counts toward the ones the illness needs, and the
 * last one cures it. Until then the next check is due a day later.
 */
export function vetVisit(a, minute) {
  const ill = a.illness;
  if (!ill) return { type: 'vet', animal: a.id, cured: false };
  if (!ill.needed) ill.needed = ILLNESSES[ill.id].visits + (ill.severity === 'critical' ? 1 : 0);
  ill.visits++;
  if (ill.severity === 'critical') {
    ill.severity = 'serious';
    ill.stageSince = minute;
  }
  if (ill.severity === 'mild' || ill.visits >= ill.needed) {
    const id = ill.id;
    cure(a, minute, 'vet');
    return { type: 'vet', animal: a.id, illness: id, cured: true };
  }
  ill.nextCheck = minute + MINUTES_PER_DAY;
  return { type: 'vet', animal: a.id, illness: ill.id, cured: false, nextCheck: ill.nextCheck };
}
