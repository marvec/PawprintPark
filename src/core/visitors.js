// Visitors as a whole crowd (PRD §10): how many are in the park, what they spend at the stands, how well their needs
// are met (food, drink, toilets, rest and shade, fun), their happiness, the litter they drop, and incidents at the
// enclosures that guards prevent. Only the scene draws a capped sample of them; the core never tracks individuals.

import { ECONOMY } from '../data/economy.js';
import { NEEDS } from '../data/animals.js';
import { lifeStage, tierOf } from './animals.js';
import { enclosuresOf } from './care.js';
import { fallIll } from './illness.js';
import { earn, spend } from './ledger.js';
import { residentsOf } from './needs.js';
import { createRng, hashString } from './rng.js';
import { binCatchShare, guardCoverage } from './staff.js';
import { wearsKit } from './enclosure.js';
import { progressOf } from './progression.js';
import { HOURS, HOURS_PER_DAY, MINUTES_PER_HOUR } from './time.js';

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const OPEN_HOURS = HOURS.close - HOURS.open;

export const VISITOR_NEEDS = /** @type {const} */ (['hunger', 'thirst', 'toilet', 'rest', 'fun']);
/** The emotion icons (PRD §10.1), in the order of the approved atlas. */
export const EMOTIONS = /** @type {const} */ (['happy', 'wowed', 'hungry', 'thirsty', 'toilet', 'tired', 'bored', 'disgusted']);
export const INCIDENTS = /** @type {const} */ (['feeding', 'litter', 'glass']);

/**
 * @typedef {{ arrivals: number[], inPark: number, litter: number, toilets: number, happiness: number,
 *   dayVisitors: number, happySum: number, happyHours: number, sales: Record<string, number>, bins: number }} Crowd
 *   `arrivals`: the last few open hours' arrivals (the crowd in the park is their sum); `litter`: pieces on the
 *   paths; `toilets`: how clean they are (0–100); `dayVisitors`: yesterday's visitors (or today's so far, if more),
 *   the scale for needs; `happySum`/`happyHours`: today's happiness, for the day's average; `sales`: this month's
 *   sales per stand kind and tickets per attraction; `bins`: litter pieces in the bins, all together (each holds
 *   `binHolds`; full ones catch nothing more until they're emptied).
 */

/** @returns {Crowd} */
export const newCrowd = () => ({ arrivals: [], inPark: 0, litter: 0, toilets: 100, happiness: 60, dayVisitors: 0, happySum: 0, happyHours: 0, sales: {}, bins: 0 });

export const crowdOf = (state) => (state.crowd ??= newCrowd());

/** How many of each kind of placement there are. */
export function countKinds(state) {
  const n = {};
  for (const p of state.placements) n[p.kind] = (n[p.kind] ?? 0) + 1;
  return n;
}

export const STAND_KINDS = Object.keys(ECONOMY.stands);
export const ATTRACTION_KINDS = Object.keys(ECONOMY.attractions);

/**
 * The prices' steps: the entrance fee, each stand type and each attraction's tickets. A save from before milestone
 * 8b has one step for every stand (a number): each type takes it.
 * @returns {{ entrance: number, stands: Record<string, number>, tickets: Record<string, number> }}
 */
export function normalizePrices(prices = {}) {
  const fair = ECONOMY.fairStep;
  const one = typeof prices.stands === 'number' ? prices.stands : null;
  const stands = Object.fromEntries(STAND_KINDS.map((k) => [k, one ?? prices.stands?.[k] ?? fair]));
  const tickets = Object.fromEntries(ATTRACTION_KINDS.map((k) => [k, prices.tickets?.[k] ?? fair]));
  return { entrance: prices.entrance ?? fair, stands, tickets };
}

/** One stand type's slider step. */
export const standStep = (state, kind) => {
  const s = state.prices?.stands;
  return (typeof s === 'number' ? s : s?.[kind]) ?? ECONOMY.fairStep;
};

/** One attraction's ticket step. */
export const ticketStep = (state, kind) => state.prices?.tickets?.[kind] ?? ECONOMY.fairStep;

/** Stand and ticket prices rise with reputation, like the entrance fee (±10% at 0 and 100). */
export const priceFactor = (reputation = 50) => 1 + (ECONOMY.priceReputation * (reputation - 50)) / 50;

/** A stand's price at a slider step, in whole coins (at least 1). */
export const standPrice = (kind, step = ECONOMY.fairStep, reputation = 50) =>
  Math.max(1, Math.round(ECONOMY.stands[kind].price * priceFactor(reputation) * ECONOMY.priceSteps[step].price));

/** An attraction's ticket at a slider step, in whole coins (at least 1). */
export const ticketPrice = (kind, step = ECONOMY.fairStep, reputation = 50) =>
  Math.max(1, Math.round(ECONOMY.attractions[kind].price * priceFactor(reputation) * ECONOMY.priceSteps[step].price));

/**
 * What the stands' prices do to happiness: half the price step's effect, averaged over the stands built (each stand
 * counts once). No stands, no effect.
 */
export function standsHappiness(state, n = countKinds(state)) {
  let sum = 0;
  let count = 0;
  for (const kind of STAND_KINDS) {
    if (!n[kind]) continue;
    sum += n[kind] * ECONOMY.priceSteps[standStep(state, kind)].happiness;
    count += n[kind];
  }
  return count ? sum / count / 2 : 0;
}

/**
 * The live prediction under a stand's or an attraction's slider: at each step, the price, about how many buy or ride
 * a day (at most what the stands or rides there serve), the change against today's step, and the happiness it
 * makes (for stands; a ride's price works through the fun its riders have).
 * @param {'stands' | 'tickets'} which
 * @returns {{ step: number, price: number, perDay: number, change: number, happiness: number }[]}
 */
export function salesPrediction(state, which, kind, visitors = crowdOf(state).dayVisitors) {
  const n = countKinds(state)[kind] ?? 0;
  const spec = which === 'stands' ? ECONOMY.stands[kind] : ECONOMY.attractions[kind];
  const now = which === 'stands' ? standStep(state, kind) : ticketStep(state, kind);
  const perDay = (step) => {
    const want = visitors * spec.chance * ECONOMY.priceSteps[step].visitors;
    return n ? Math.min(want, n * spec.serves) : want;
  };
  const base = perDay(now);
  return ECONOMY.priceSteps.map((st, step) => {
    const v = perDay(step);
    return {
      step,
      price: (which === 'stands' ? standPrice : ticketPrice)(kind, step, state.reputation ?? 50),
      perDay: Math.round(v),
      change: base > 0 ? Math.round((v / base - 1) * 100) : 0,
      happiness: which === 'stands' ? st.happiness / 2 : 0,
    };
  });
}

/**
 * How well each need is met (0–100) for a day's visitors: from the need's floor with nothing there up to 100 when
 * there is enough for everyone. Toilets count less when dirty.
 * @returns {Record<typeof VISITOR_NEEDS[number], number>}
 */
export function needScores(state, visitors = crowdOf(state).dayVisitors) {
  const n = countKinds(state);
  const supply = { hunger: 0, thirst: 0, toilet: 0, rest: 0, fun: 0 };
  for (const [kind, s] of Object.entries(ECONOMY.stands)) supply[s.need] += (n[kind] ?? 0) * s.serves;
  // Rides: how many ride follows the ticket's price, and so does the fun.
  for (const [kind, a] of Object.entries(ECONOMY.attractions)) supply.fun += (n[kind] ?? 0) * a.serves * ECONOMY.priceSteps[ticketStep(state, kind)].visitors;
  supply.toilet = (n.toilet ?? 0) * ECONOMY.toiletServes * (0.4 + (0.6 * crowdOf(state).toilets) / 100);
  const shade = Object.entries(ECONOMY.decorations).filter(([, d]) => d.shade).reduce((s, [k]) => s + (n[k] ?? 0), 0);
  supply.rest = (n.bench ?? 0) * ECONOMY.benchServes + shade * ECONOMY.shadeServes;
  const demand = Math.max(10, visitors);
  const out = /** @type {any} */ ({});
  for (const need of VISITOR_NEEDS) {
    const { floor } = ECONOMY.visitorNeeds[need];
    out[need] = Math.round(floor + (100 - floor) * Math.min(1, supply[need] / demand));
  }
  return out;
}

/** What litter on the paths costs in happiness: pieces against the crowd's size. */
export const litterPenalty = (state, visitors = crowdOf(state).dayVisitors) =>
  Math.min(30, (crowdOf(state).litter * ECONOMY.litterHappiness * 100) / Math.max(100, visitors));

/** The happiness bonus from landmarks and decorations, each capped (economy.md §3.8). */
export function sightsBonus(state) {
  const n = countKinds(state);
  const landmarks = ECONOMY.landmarks.filter((l) => n[l.id]).length;
  const decorations = [...Object.keys(ECONOMY.decorations), ...Object.keys(ECONOMY.seasonal)].reduce((s, k) => s + (n[k] ?? 0), 0);
  return {
    landmarks: Math.min(ECONOMY.landmarkCap, landmarks * ECONOMY.landmarkHappiness),
    decorations: Math.min(ECONOMY.decorationCap, decorations * ECONOMY.decorationHappiness),
  };
}

/** How much an animal on the loose frightens the crowd (PRD §13.2): the worst escape now, 0 when none is out. */
export function escapeFear(state) {
  let fear = 0;
  for (const a of state.animals) {
    if (!a.escape) continue;
    fear = Math.max(fear, ECONOMY.escapeMood[NEEDS[a.species]?.contact === 'dangerous' ? 'dangerous' : 'ordinary']);
  }
  return fear;
}

/**
 * Visitor happiness (PRD §10.2) and what makes it: the needs, the prices (the entrance fee and each stand type's),
 * litter, an animal on the loose, landmarks and decorations. Its reasons are the needs below 70, worst first, litter
 * and an escape.
 * @returns {{ happiness: number, needs: Record<string, number>, price: number, litter: number, landmarks: number,
 *   decorations: number, reasons: { id: string, value: number }[] }}
 */
export function visitorMood(state, visitors = crowdOf(state).dayVisitors) {
  const needs = needScores(state, visitors);
  let h = 0;
  for (const need of VISITOR_NEEDS) h += ECONOMY.visitorNeeds[need].weight * needs[need];
  const price = ECONOMY.priceSteps[state.prices?.entrance ?? ECONOMY.fairStep].happiness + standsHappiness(state);
  const litter = litterPenalty(state, visitors);
  const sights = sightsBonus(state);
  const fear = escapeFear(state);
  const happiness = Math.round(clamp(h + price - litter - fear + sights.landmarks + sights.decorations));
  const reasons = VISITOR_NEEDS.filter((k) => needs[k] < 70).map((id) => ({ id, value: needs[id] }));
  if (litter >= 3) reasons.push({ id: 'litter', value: Math.round(100 - litter * 3) });
  if (fear) reasons.push({ id: 'escape', value: Math.round(100 - fear * 3) });
  reasons.sort((a, b) => a.value - b.value);
  return { happiness, needs, price, litter: Math.round(litter), fear, ...sights, reasons };
}

/**
 * The crowd's emotions for the walking sample (PRD §10.1): weights per icon, from the needs, litter, the happiness
 * and how wow the animals are (rare ones, babies).
 * @returns {Record<typeof EMOTIONS[number], number>}
 */
export function emotionMix(state, minute = state.clock.minute) {
  const mood = visitorMood(state);
  const n = mood.needs;
  const rare = new Set(state.animals.filter((a) => tierOf(a.species) >= 3).map((a) => a.species)).size;
  const babies = state.animals.filter((a) => lifeStage(a, minute) === 'baby').length;
  return {
    happy: Math.max(5, mood.happiness - 30),
    wowed: Math.min(30, 4 + rare * 3 + babies * 2),
    hungry: (100 - n.hunger) / 2,
    thirsty: (100 - n.thirst) / 2,
    toilet: (100 - n.toilet) / 2,
    tired: (100 - n.rest) / 2,
    bored: (100 - n.fun) / 2,
    disgusted: mood.litter * 2,
  };
}

/**
 * Picks an emotion for one visitor of the sample from the mix, by its seed: most visitors show none (null).
 * @returns {null | typeof EMOTIONS[number]}
 */
export function emotionFor(mix, seed, share = 0.45) {
  const rng = createRng(seed);
  if (rng.next() > share) return null;
  const total = EMOTIONS.reduce((s, e) => s + mix[e], 0);
  let r = rng.next() * total;
  for (const e of EMOTIONS) {
    r -= mix[e];
    if (r <= 0) return e;
  }
  return 'happy';
}

/**
 * One open hour of the crowd: `come` new visitors arrive; the crowd in the park is the last few hours' arrivals.
 * They buy at the stands and ride the attractions (each serves its share of the day), drop litter that the bins don't catch, and use
 * the toilets. The hour's happiness counts toward the day's.
 * @returns {object[]} events
 */
export function crowdHour(state, hour, come) {
  const c = crowdOf(state);
  const minute = hour * MINUTES_PER_HOUR;
  c.arrivals.push(come);
  while (c.arrivals.length > ECONOMY.stayHours) c.arrivals.shift();
  c.inPark = c.arrivals.reduce((s, v) => s + v, 0);
  const n = countKinds(state);
  const today = state.ledger.today.visitors;
  c.dayVisitors = Math.max(c.dayVisitors, today);
  // Sales: each stand type at its own price, and each attraction's tickets; a slider's step changes how many buy or
  // ride (like the fee's visitors), up to what the stands or rides there serve in an hour.
  const rep = state.reputation ?? 50;
  const sell = (kind, spec, step, price, income, goods) => {
    const count = n[kind] ?? 0;
    if (!count || !come) return;
    const want = come * spec.chance * ECONOMY.priceSteps[step].visitors;
    const sold = Math.min(want, (count * spec.serves) / OPEN_HOURS) + (c.carry?.[kind] ?? 0);
    const whole = Math.floor(sold);
    (c.carry ??= {})[kind] = sold - whole;
    if (!whole) return;
    const coins = whole * price;
    earn(state, income, coins);
    if (goods) spend(state, 'goods', Math.round(coins * ECONOMY.goods));
    c.sales[kind] = (c.sales[kind] ?? 0) + whole;
  };
  for (const [kind, s] of Object.entries(ECONOMY.stands)) sell(kind, s, standStep(state, kind), standPrice(kind, standStep(state, kind), rep), s.income, true);
  for (const [kind, a] of Object.entries(ECONOMY.attractions)) sell(kind, a, ticketStep(state, kind), ticketPrice(kind, ticketStep(state, kind), rep), 'rides', false);
  // Litter and the toilets. The bins catch their share while they have room (PRD §9: janitors empty them).
  const dropped = come * ECONOMY.litterPerVisitor;
  const holds = (n.bin ?? 0) * ECONOMY.binHolds;
  const inBins = Math.min(holds, c.bins ?? 0);
  const caught = Math.min(holds - inBins, dropped * binCatchShare(come, (n.bin ?? 0) / OPEN_HOURS));
  c.bins = inBins + caught;
  c.litter = Math.min(500, c.litter + dropped - caught);
  if (n.toilet) c.toilets = clamp(c.toilets - (come * ECONOMY.toiletDirt) / 100 / n.toilet);
  // Happiness, for the day's average and the reputation.
  c.happiness = visitorMood(state).happiness;
  c.happySum += c.happiness;
  c.happyHours++;
  return [...incidentsHour(state, hour, minute), ...vandalismHour(state, hour, minute)];
}

/** After closing, the park empties. */
export function crowdClosed(state) {
  const c = crowdOf(state);
  c.arrivals = [];
  c.inPark = 0;
}

/** The day's visitor happiness (the open hours' average, or the current mood on a day with none). */
export function dayHappiness(state) {
  const c = crowdOf(state);
  return c.happyHours ? c.happySum / c.happyHours : visitorMood(state).happiness;
}

/** At midnight: the day's numbers reset; yesterday's visitors scale tomorrow's needs; some litter blows away. */
export function crowdDay(state, visitors) {
  const c = crowdOf(state);
  c.dayVisitors = visitors;
  c.litter *= 1 - ECONOMY.litterFade;
  c.happySum = 0;
  c.happyHours = 0;
}

// ---- Incidents (PRD §10.3) ---------------------------------------------------------------------------------------

/** The chance of an incident at an enclosure this hour: grows with the crowd, drops where a guard covers it. */
export function incidentChance(inPark, covered) {
  const base = Math.min(ECONOMY.incidentCap, (ECONOMY.incidentBase * inPark) / 100);
  return base * (covered ? 1 - ECONOMY.guardCut : 1);
}

/**
 * Each open hour, each enclosure with animals may have an incident: a visitor feeds something harmful (the animal's
 * health drops and it may fall ill), throws litter in (the enclosure gets dirtier) or bangs on the glass (the animal
 * is upset). The animal's details show the cause.
 * @returns {object[]} events
 */
export function incidentsHour(state, hour, minute) {
  const c = crowdOf(state);
  if (!c.inPark) return [];
  const covered = guardCoverage(state, hour % HOURS_PER_DAY);
  const events = [];
  for (const p of enclosuresOf(state)) {
    const residents = residentsOf(state, p.id).filter((a) => !a.escape);
    if (!residents.length) continue;
    const rng = createRng(hashString(`${state.seed}:incident:${p.id}:${hour}`));
    if (rng.next() >= incidentChance(c.inPark, covered.has(p.id))) continue;
    const kind = rng.pick(INCIDENTS);
    const a = rng.pick(residents);
    if (kind === 'feeding') {
      a.stats.health = clamp(a.stats.health - 8);
      if (!a.illness && rng.next() < 0.3) {
        const e = fallIll(a, 'stomach-bug', minute);
        if (e) events.push(e);
      }
    } else if (kind === 'litter') p.care.cleanliness = clamp(p.care.cleanliness - 15);
    else a.stats.happiness = clamp(a.stats.happiness - 15);
    a.incident = { kind, minute };
    const y = progressOf(state).year;
    if (y) y.incidents = (y.incidents ?? 0) + 1;
    events.push({ type: 'incident', kind, enclosure: p.id, animal: a.id });
  }
  return events;
}

// ---- Vandalism (PRD §9) -------------------------------------------------------------------------------------------

/** The chance of vandalism at an enclosure this hour: grows with the crowd, drops where a guard covers it. */
export function vandalChance(inPark, covered) {
  const base = Math.min(ECONOMY.vandalCap, (ECONOMY.vandalBase * inPark) / 100);
  return base * (covered ? 1 - ECONOMY.guardCut : 1);
}

/**
 * Each open hour, each enclosure may be vandalised: the fence is damaged, or the equipment where it has any that
 * wears. Guards prevent most of it where they cover. An alert says so for a few hours (`care.vandal`).
 * @returns {object[]} events
 */
export function vandalismHour(state, hour, minute) {
  const c = crowdOf(state);
  if (!c.inPark) return [];
  const covered = guardCoverage(state, hour % HOURS_PER_DAY);
  const events = [];
  for (const p of enclosuresOf(state)) {
    const rng = createRng(hashString(`${state.seed}:vandal:${p.id}:${hour}`));
    if (rng.next() >= vandalChance(c.inPark, covered.has(p.id))) continue;
    const kit = wearsKit(state, p) && rng.next() < 0.5;
    if (!kit && p.care.broken) continue;
    if (kit) p.care.kit = clamp((p.care.kit ?? 100) - ECONOMY.vandalKit);
    else p.care.fence = clamp(p.care.fence - ECONOMY.vandalFence);
    p.care.vandal = minute;
    events.push({ type: 'vandalism', enclosure: p.id, what: kit ? 'kit' : 'fence' });
  }
  return events;
}
