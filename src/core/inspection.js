// The welfare inspector (PRD §13.3): once a year, on a day and at an hour from the zoo's seed, the inspector walks
// the zoo for a few hours, then grades welfare, cleanliness and safety (each 0–100). Their average picks a letter: a
// good one gives stars, reputation and XP; a bad one a fine and lost reputation. The score feeds reputation until the
// next visit (economy.js, the "Last inspection" driver).

import { CARE, NEEDS } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { enclosuresOf } from './care.js';
import { boostReputation, cleanlinessOf, gainXp, welfareOf } from './economy.js';
import { spend } from './ledger.js';
import { progressOf } from './progression.js';
import { createRng, hashString } from './rng.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, MINUTES_PER_HOUR, START_MINUTE } from './time.js';
import { crowdOf } from './visitors.js';

/** How many past visits the zoo remembers. */
export const INSPECTIONS_KEPT = 10;

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;

/**
 * The inspector's visit in a year (0 is the zoo's first): arrival and departure (in-game minutes). A random day from
 * the seed, but not in a new zoo's first `inspectionGrace` days.
 * @returns {{ year: number, arrive: number, leave: number }}
 */
export function inspectionVisit(state, year) {
  const rng = createRng(hashString(`${state.seed}:inspection:${year}`));
  const first = Math.ceil(START_MINUTE / MINUTES_PER_DAY) + ECONOMY.inspectionGrace;
  const from = year === 0 ? first : 0;
  const day = year * DAYS_PER_YEAR + from + rng.int(0, DAYS_PER_YEAR - from - 1);
  const hour = rng.pick(ECONOMY.inspectionArrive);
  const arrive = day * MINUTES_PER_DAY + hour * MINUTES_PER_HOUR;
  return { year, arrive, leave: arrive + ECONOMY.inspectionHours * MINUTES_PER_HOUR };
}

/** The visit under way at a minute (a forced one from the dev helper first), or null. */
export function inspectorHere(state, minute = state.clock.minute) {
  const forced = state.flags?.inspector;
  if (forced && minute >= forced.arrive && minute < forced.leave) return forced;
  const v = inspectionVisit(state, Math.floor(minute / YEAR));
  if (minute < v.arrive || minute >= v.leave) return null;
  if (progressOf(state).inspections.some((i) => i.year === v.year && !i.forced)) return null;
  return v;
}

/** Brings the inspector now (dev helper): they look round for the usual hours, then grade the zoo. */
export function forceInspection(state, minute = state.clock.minute) {
  const arrive = Math.floor(minute / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
  state.flags.inspector = { year: Math.floor(minute / YEAR), arrive, leave: arrive + ECONOMY.inspectionHours * MINUTES_PER_HOUR, forced: true };
  return state.flags.inspector;
}

/**
 * The three grades as the inspector would give them now (0–100 each), with what took safety points off.
 * @returns {{ welfare: number, cleanliness: number, safety: number, score: number, safetyNotes: { id: string, count: number, points: number }[] }}
 */
export function inspectionGrades(state) {
  const welfare = welfareOf(state);
  const toilets = state.placements.some((p) => p.kind === 'toilet') ? crowdOf(state).toilets : null;
  const clean = cleanlinessOf(state);
  const cleanliness = toilets == null ? clean : clean * 0.8 + toilets * 0.2;
  const S = ECONOMY.safety;
  const fences = enclosuresOf(state);
  const y = progressOf(state).year ?? {};
  const dangerous = state.animals.some((a) => NEEDS[a.species]?.contact === 'dangerous');
  const guards = (state.staff ?? []).some((m) => m.role === 'guard');
  const notes = [
    { id: 'broken', count: fences.filter((p) => p.care.broken).length, each: S.broken },
    { id: 'worn', count: fences.filter((p) => !p.care.broken && p.care.fence < CARE.warn.fence[0]).length, each: S.worn },
    { id: 'escapes', count: y.escapes ?? 0, each: S.escape },
    { id: 'out', count: state.animals.filter((a) => a.escape).length, each: S.out },
    { id: 'incidents', count: y.incidents ?? 0, each: S.incident, cap: S.incidentCap },
    { id: 'guards', count: dangerous && !guards ? 1 : 0, each: S.noGuard },
  ]
    .filter((n) => n.count > 0)
    .map((n) => ({ id: n.id, count: n.count, points: Math.min(n.cap ?? Infinity, n.count * n.each) }));
  const safety = clamp(100 - notes.reduce((s, n) => s + n.points, 0));
  const g = { welfare: Math.round(welfare), cleanliness: Math.round(clamp(cleanliness)), safety: Math.round(safety) };
  return { ...g, score: Math.round((g.welfare + g.cleanliness + g.safety) / 3), safetyNotes: notes };
}

/** The letter for a score, and what it brings. */
export const gradeOf = (score) => ECONOMY.inspectionGrades.find((g) => score >= g.from) ?? ECONOMY.inspectionGrades.at(-1);

/**
 * The inspector grades the zoo: stars, reputation and XP for a good grade; a fine and lost reputation for a bad one.
 * The score becomes the reputation's "Last inspection" driver.
 * @returns {object[]} events: the `inspection` (with its grades, letter, stars, reputation, XP and fine), then XP
 */
export function inspect(state, minute, visit = { year: Math.floor(minute / YEAR) }) {
  const grades = inspectionGrades(state);
  const g = gradeOf(grades.score);
  const fine = g.fine ? g.fine + (g.fineLevel ?? 0) * (state.level ?? 1) : 0;
  if (fine) spend(state, 'fines', fine);
  if (g.stars) state.stars += g.stars;
  if (g.rep) boostReputation(state, g.rep, minute);
  state.inspection = grades.score;
  const record = {
    year: visit.year, minute, ...grades, grade: g.grade, stars: g.stars ?? 0, rep: g.rep ?? 0, xp: g.xp ?? 0, fine, ...(visit.forced ? { forced: true } : {}),
  };
  const pr = progressOf(state);
  pr.inspections.push(record);
  if (pr.inspections.length > INSPECTIONS_KEPT) pr.inspections.splice(0, pr.inspections.length - INSPECTIONS_KEPT);
  return [{ type: 'inspection', ...record }, ...gainXp(state, g.xp ?? 0, 'inspection')];
}

/**
 * The hour's inspection: when a visit ends this hour, the zoo is graded. The tutorial's zoo isn't inspected (its visit
 * that year is skipped).
 * @returns {object[]} events
 */
export function inspectionHour(state, hour, gentle = false) {
  const minute = hour * MINUTES_PER_HOUR;
  const forced = state.flags?.inspector;
  if (forced && forced.leave === minute) {
    state.flags.inspector = null;
    return inspect(state, minute, forced);
  }
  const v = inspectionVisit(state, Math.floor(minute / YEAR));
  if (v.leave !== minute || gentle) return [];
  if (progressOf(state).inspections.some((i) => i.year === v.year && !i.forced)) return [];
  return inspect(state, minute, v);
}

/** The inspector's arrival this hour (for a notice), or null. */
export function inspectorArrives(state, hour) {
  const minute = hour * MINUTES_PER_HOUR;
  const forced = state.flags?.inspector;
  if (forced && forced.arrive === minute) return { type: 'inspector', arrive: minute, leave: forced.leave };
  const v = inspectionVisit(state, Math.floor(minute / YEAR));
  return v.arrive === minute ? { type: 'inspector', arrive: minute, leave: v.leave } : null;
}
