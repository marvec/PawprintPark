// Guided play (PRD §12.2–§12.4, §15.1): the neglected-sheep tutorial as guided goals, then always three active goals
// that fit the zoo, a permanent achievements list, yearly zoo awards, and one-off tips when a feature unlocks. All
// derived from the state and the seed, so the same zoo always gets the same goals.

import { ECONOMY } from '../data/economy.js';
import { SPECIES } from '../data/species.js';
import { enclosureAt, headOf } from './enclosure.js';
import { enclosuresOf } from './care.js';
import { earn, total } from './ledger.js';
import { projectsFunded } from './economy.js';
import { addXp, isBuilt, isUnlocked, newYear, progressOf, speciesLevel } from './progression.js';
import { createRng, hashString } from './rng.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, START_MINUTE } from './time.js';

// ---- The tutorial (PRD §15.1) ----------------------------------------------------------------------------------------

/** The tutorial's steps, in order. */
export const TUTORIAL_STEPS = ['walk', 'clean', 'feed', 'name', 'treat', 'goat', 'fee'];

export const tutorialActive = (state) => state.flags?.tutorial === 'active';

/** The tutorial's sheep and her enclosure (from the state; older saves find the founder ewe). */
export function tutorialOf(state) {
  if (!state.tutorial) {
    const sheep = state.animals.find((a) => a.species === 'domestic-sheep' && a.origin === 'founder');
    state.tutorial = { sheep: sheep?.id ?? null, enclosure: sheep?.enclosure ?? null, done: [] };
  }
  return state.tutorial;
}

/** The tutorial's pen: the enclosure it was, or the one it was joined into (which holds the care). */
export function tutorialPen(state) {
  const t = tutorialOf(state);
  return headOf(state, state.placements.find((p) => p.id === t.enclosure) ?? null) ?? null;
}

/**
 * Each step: done (it stays done once it was), and progress for the ones with parts.
 * @returns {{ id: string, key: string, done: boolean, progress?: [number, number] }[]}
 */
export function tutorialSteps(state) {
  const t = tutorialOf(state);
  const sheep = state.animals.find((a) => a.id === t.sheep) ?? null;
  const pen = tutorialPen(state);
  const here = enclosureAt(state, state.keeper.x, state.keeper.z);
  const fed = pen ? Object.values(pen.care.feeder).some((n) => n > 0) : true;
  const watered = pen ? pen.care.water >= 50 : true;
  const now = {
    walk: !!pen && here?.id === pen.id,
    clean: !pen || (pen.care.poop.length === 0 && pen.care.cleanliness >= 60),
    feed: fed && watered,
    name: !sheep || !!sheep.name,
    treat: !sheep || !sheep.illness,
    goat: state.animals.some((a) => a.species === 'domestic-goat'),
    fee: !!state.flags?.feeSet,
  };
  return TUTORIAL_STEPS.map((id) => ({
    id,
    key: `goal.tutorial.${id}`,
    done: t.done.includes(id) || now[id],
    ...(id === 'feed' ? { progress: /** @type {[number, number]} */ ([Number(fed) + Number(watered), 2]) } : {}),
  }));
}

/** The step to do now, or null when every step is done. */
export const tutorialStep = (state) => tutorialSteps(state).find((s) => !s.done) ?? null;

/**
 * Marks the steps done so far; when the last one is done the tutorial ends with its reward.
 * @returns {object[]} events
 */
export function tickTutorial(state, minute = state.clock.minute) {
  if (!tutorialActive(state)) return [];
  const t = tutorialOf(state);
  const events = [];
  for (const s of tutorialSteps(state)) {
    if (!s.done || t.done.includes(s.id)) continue;
    t.done.push(s.id);
    events.push({ type: 'tutorial-step', step: s.id });
  }
  if (t.done.length === TUTORIAL_STEPS.length) events.push(...endTutorial(state, 'done', minute));
  return events;
}

/** Ends the tutorial, finished or skipped: 1,000 Z either way (PRD §15.1), and the goals begin. */
export function endTutorial(state, how = 'skipped', minute = state.clock.minute) {
  if (!tutorialActive(state)) return [];
  state.flags.tutorial = how;
  earn(state, 'rewards', ECONOMY.tutorialReward);
  return [{ type: 'tutorial-done', how, coins: ECONOMY.tutorialReward }, ...fillGoals(state, minute)];
}

/** Where the tutorial points now: an enclosure, an animal, the feeder, a pile, or a button. */
export function tutorialTarget(state) {
  const s = tutorialStep(state);
  if (!s || !tutorialActive(state)) return null;
  const t = tutorialOf(state);
  const pen = tutorialPen(state)?.id ?? t.enclosure;
  if (s.id === 'walk' || s.id === 'clean') return { kind: 'enclosure', id: pen };
  if (s.id === 'feed') return { kind: 'feeder', id: pen };
  if (s.id === 'name' || s.id === 'treat') return { kind: 'animal', id: t.sheep };
  if (s.id === 'goat') return { kind: 'button', id: 'shop' };
  return { kind: 'button', id: 'stats' };
}

// ---- Goals (PRD §12.2) -------------------------------------------------------------------------------------------------

/**
 * @typedef {{ id: number, kind: string, params: Record<string, string | number>, target: number, base: number,
 *   stars: number, since: number }} Goal
 *   `since`: the minute it was set.
 */

const next = (steps, now) => steps.find((n) => n > now) ?? null;
const owned = (state) => new Set(state.animals.map((a) => a.species));
const visitorsBest = (state) => Math.max(state.ledger?.today?.visitors ?? 0, ...(state.ledger?.days ?? []).slice(-1).map((d) => d.visitors));

/** What each kind of goal has reached so far. */
function measure(state, g) {
  const pr = progressOf(state);
  switch (g.kind) {
    case 'own':
      return owned(state).has(String(g.params.species)) ? 1 : 0;
    case 'breed':
      return (pr.births[g.params.species] ?? 0) - g.base;
    case 'open':
      return state.placements.some((p) => p.kind === 'enclosure' && p.biome === g.params.biome) ? 1 : 0;
    case 'visitors':
      return visitorsBest(state);
    case 'animals':
      return state.animals.length;
    case 'species':
      return owned(state).size;
    case 'reputation':
      return Math.round(state.reputation);
    case 'happy':
      return pr.happyStreak;
    case 'upgrade':
      return Math.max(0, ...enclosuresOf(state).map((p) => p.upgrade ?? 0));
    case 'fund':
      return projectsFunded(state) - g.base;
    case 'profit': {
      const m = state.ledger?.months.at(-1);
      return m ? Math.round(total(m.income) - total(m.expenses)) : 0;
    }
    default:
      return 0;
  }
}

/** A goal's progress, [have, need]. */
export const goalProgress = (state, g) => /** @type {[number, number]} */ ([Math.max(0, Math.min(g.target, measure(state, g))), g.target]);

/** Goals that would fit the zoo now, at most one of each kind. */
export function goalCandidates(state) {
  const pr = progressOf(state);
  const out = [];
  const have = owned(state);
  const add = (kind, params, target, base = 0) => out.push({ kind, params, target, base });
  // A species just unlocked that the zoo doesn't have yet.
  const open = SPECIES.filter((s) => isBuilt(s.id) && isUnlocked(state, 'species', s.id) && !have.has(s.id)).sort((a, b) => speciesLevel(b.id) - speciesLevel(a.id));
  if (open.length) add('own', { species: open[0].id }, 1);
  // A species with an adult pair that hasn't bred yet.
  const pairs = [...have].filter((sp) => !pr.bred.includes(sp) && state.animals.some((a) => a.species === sp && a.sex === 'male') && state.animals.some((a) => a.species === sp && a.sex === 'female'));
  if (pairs.length) add('breed', { species: pairs[0] }, 1, pr.births[pairs[0]] ?? 0);
  // A biome that's unlocked but has no enclosure.
  const biomes = Object.keys(ECONOMY.biomeUnlock).filter((b) => isUnlocked(state, 'biome', b) && !state.placements.some((p) => p.kind === 'enclosure' && p.biome === b));
  if (biomes.length) add('open', { biome: biomes[0] }, 1);
  const v = next(ECONOMY.goalVisitors, visitorsBest(state));
  if (v && state.animals.length) add('visitors', { count: v }, v);
  const n = next(ECONOMY.goalAnimals, state.animals.length);
  if (n) add('animals', { count: n }, n);
  const s = next(ECONOMY.goalSpecies, have.size);
  if (s && open.length) add('species', { count: s }, s);
  const r = next(ECONOMY.goalReputation, Math.round(state.reputation));
  if (r) add('reputation', { count: r }, r);
  const h = next(ECONOMY.goalHappyDays, pr.happyStreak);
  if (h && state.animals.length) add('happy', { count: h }, h);
  const up = Math.max(0, ...enclosuresOf(state).map((p) => p.upgrade ?? 0));
  if (up < ECONOMY.upgradeFactors.length && (state.level ?? 1) >= 3) add('upgrade', { level: up + 1 }, up + 1);
  if (isUnlocked(state, 'conservation')) add('fund', {}, 1, projectsFunded(state));
  const lastProfit = (() => {
    const m = state.ledger?.months.at(-1);
    return m ? total(m.income) - total(m.expenses) : 0;
  })();
  const pf = next(ECONOMY.goalProfit, lastProfit);
  if (pf && (state.level ?? 1) >= 3) add('profit', { count: pf }, pf);
  return out;
}

/**
 * Tops the active goals up to three, picking fitting ones by the seed (never two of a kind at once).
 * @returns {object[]} events
 */
export function fillGoals(state, minute = state.clock.minute) {
  if (tutorialActive(state)) return [];
  const pr = progressOf(state);
  const events = [];
  while (pr.goals.length < ECONOMY.activeGoals) {
    const kinds = new Set(pr.goals.map((g) => g.kind));
    const pool = goalCandidates(state).filter((c) => !kinds.has(c.kind) && measure(state, { ...c, id: 0, stars: 0 }) < c.target);
    if (!pool.length) break;
    const rng = createRng(hashString(`${state.seed}:goal:${pr.goalSerial}`));
    const weights = pool.map((c) => ECONOMY.goalWeights[c.kind] ?? 1);
    let r = rng.next() * weights.reduce((a, b) => a + b, 0);
    let i = 0;
    while (r >= weights[i] && i < pool.length - 1) r -= weights[i++];
    const c = pool[i];
    const [lo, hi] = ECONOMY.goalStars;
    const g = { id: pr.goalSerial++, ...c, stars: rng.int(lo, hi), since: minute };
    pr.goals.push(g);
    events.push({ type: 'goal-new', goal: g.id });
  }
  return events;
}

/**
 * Finishes the goals that are reached (stars and XP, PRD §12.2) and replaces them. `minute`: the hour being run
 * (several can run in one frame), so the session and `runHours` set and expire goals alike.
 * @returns {object[]} events
 */
export function checkGoals(state, minute = state.clock.minute) {
  if (tutorialActive(state)) return [];
  const pr = progressOf(state);
  const events = [];
  for (const g of [...pr.goals]) {
    const [have, need] = goalProgress(state, g);
    if (have < need) {
      // A goal still open after a while (out of reach for now, or its species left) makes way for one that fits.
      if (minute - (g.since ?? minute) >= ECONOMY.goalDays * MINUTES_PER_DAY) {
        pr.goals = pr.goals.filter((x) => x !== g);
        events.push({ type: 'goal-expired', goal: g });
      }
      continue;
    }
    pr.goals = pr.goals.filter((x) => x !== g);
    pr.goalsDone++;
    const xp = ECONOMY.goalXp + ECONOMY.goalXpPerLevel * (state.level ?? 1);
    state.stars += g.stars;
    events.push({ type: 'goal-done', goal: g, stars: g.stars, xp });
    events.push(...addXp(state, xp));
  }
  events.push(...fillGoals(state, minute));
  return events;
}

// ---- Achievements (PRD §12.3) ----------------------------------------------------------------------------------------

/** Years since the last preventable death (or since the zoo opened). */
export function safeYears(state, minute) {
  const last = Math.max(START_MINUTE, ...state.remembered.filter((r) => r.cause !== 'old-age').map((r) => r.died));
  return (minute - last) / (DAYS_PER_YEAR * MINUTES_PER_DAY);
}

/** How far the zoo is toward an achievement. */
export function achievementCount(state, a, minute = state.clock.minute) {
  const pr = progressOf(state);
  switch (a.kind) {
    case 'tutorial':
      return state.flags?.tutorial === 'done' ? 1 : 0;
    case 'species':
      return owned(state).size;
    case 'animals':
      return state.animals.length;
    case 'births':
      return Object.values(pr.births).reduce((s, n) => s + n, 0);
    case 'biomes':
      return new Set(state.placements.filter((p) => p.kind === 'enclosure').map((p) => p.biome)).size;
    case 'level':
      return state.level ?? 1;
    case 'visitors':
      return pr.bestVisitors;
    case 'reputation':
      return Math.round(state.reputation);
    case 'habitat':
      return Math.max(0, ...enclosuresOf(state).map((p) => p.upgrade ?? 0));
    case 'conservation':
      return projectsFunded(state);
    case 'transfers':
      return pr.transfers;
    case 'own':
      return owned(state).has(a.species) ? 1 : 0;
    case 'safe-years':
      return Math.floor(safeYears(state, minute));
    case 'awards':
      return pr.awards.length;
    case 'landmarks':
      // Landmarks built (PRD §11.9: they count toward achievements).
      return ECONOMY.landmarks.filter((l) => state.placements.some((p) => p.kind === l.id)).length;
    case 'gold':
      // Zoopedia pages at gold (PRD §12.3): every mark earned, owned, bred and photographed (zoopedia.js).
      return (pr.photographed ?? []).filter((sp) => pr.bred.includes(sp)).length;
    default:
      return 0;
  }
}

/** The achievements list: each with its progress and when it was earned. */
export function achievementsOf(state, minute = state.clock.minute) {
  const pr = progressOf(state);
  return ECONOMY.achievements.map((a) => ({ ...a, have: Math.min(a.count, achievementCount(state, a, minute)), earned: pr.achievements[a.id] ?? null }));
}

/** Records newly earned achievements (they stay earned). */
export function checkAchievements(state, minute = state.clock.minute) {
  const pr = progressOf(state);
  const events = [];
  for (const a of ECONOMY.achievements) {
    if (pr.achievements[a.id] != null) continue;
    if (achievementCount(state, a, minute) >= a.count) {
      pr.achievements[a.id] = minute;
      events.push({ type: 'achievement', id: a.id });
    }
  }
  return events;
}

// ---- Awards (PRD §12.4) -----------------------------------------------------------------------------------------------

/** The year's averages the awards judge. */
export function yearMeasures(state) {
  const y = progressOf(state).year ?? newYear();
  const d = Math.max(1, y.days);
  return { happiness: y.happiness / d, visitors: y.visitors / d, cleanliness: y.cleanliness / d, projects: y.projects, days: y.days };
}

/**
 * The yearly awards (at the end of each in-game year): each one reached gives a trophy grade (bronze, silver, gold),
 * its stars and 150 XP. `year` is the year that ended.
 * @returns {object[]} events
 */
export function yearAwards(state, year) {
  const pr = progressOf(state);
  const m = yearMeasures(state);
  const events = [];
  // A zoo open for less than a month that year isn't judged.
  if (m.days >= 7) {
    for (const aw of ECONOMY.awards) {
      const value = m[aw.measure];
      const grade = aw.grades.filter((g) => value >= g).length - 1;
      if (grade < 0) continue;
      const stars = ECONOMY.awardStars[grade];
      pr.awards.push({ year, id: aw.id, grade });
      state.stars += stars;
      events.push({ type: 'award', year, id: aw.id, grade, stars, xp: ECONOMY.awardXp });
      events.push(...addXp(state, ECONOMY.awardXp));
    }
  }
  pr.year = newYear();
  return events;
}

// ---- One-off tips (PRD §15.1) -----------------------------------------------------------------------------------------

/** Tips that introduce a feature once it unlocks: id, icon, and when it's due. */
export const TIPS = [
  { id: 'goals', icon: 'flag', due: (s) => !tutorialActive(s) },
  { id: 'market', icon: 'heart', due: (s) => !tutorialActive(s) && (s.level ?? 1) >= 2 },
  { id: 'joining', icon: 'grid', due: (s) => (s.level ?? 1) >= 3 },
  { id: 'upgrade', icon: 'sparkle', due: (s) => (s.level ?? 1) >= 4 },
  { id: 'storehouse', icon: 'storage', due: (s) => (s.level ?? 1) >= ECONOMY.storeUnlock[0] },
  { id: 'exchange', icon: 'sparkle', due: (s) => !tutorialActive(s) && s.stars >= 40 },
  { id: 'loan', icon: 'tag', due: (s) => !tutorialActive(s) && s.coins < 200 },
  { id: 'transfer', icon: 'heart', due: (s) => progressOf(s).bred.length > 0 },
  { id: 'conservation', icon: 'shield', due: (s) => isUnlocked(s, 'conservation') },
  { id: 'cart', icon: 'cart', due: (s) => isUnlocked(s, 'cart') },
];

/** The next tip to show, or null. */
export function pendingTip(state) {
  const seen = progressOf(state).tips;
  return TIPS.find((t) => !seen.includes(t.id) && t.due(state)) ?? null;
}

export function seeTip(state, id) {
  const seen = progressOf(state).tips;
  if (!seen.includes(id)) seen.push(id);
}
