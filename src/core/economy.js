// The zoo's money and standing (PRD §11): appeal, visitors and the entrance fee, reputation, loans, the star
// exchange, the storehouse, conservation projects, and the hourly, daily and monthly bookkeeping. Every number comes
// from src/data/economy.js (economy.md explains them). Visitors are counted for the whole crowd (visitors.js: their
// needs, the stands, litter and incidents); staff are paid monthly (staff.js); the weather changes how many come
// (weather.js).

import { ECONOMY } from '../data/economy.js';
import { NEEDS } from '../data/animals.js';
import { lifeStage, tierOf } from './animals.js';
import { enclosuresOf } from './care.js';
import { headOf } from './enclosure.js';
import { closeDay, closeMonth, earn, spend } from './ledger.js';
import { addXp, isUnlocked, newYear, progressOf } from './progression.js';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, HOURS, MINUTES_PER_DAY, isZooOpen } from './time.js';
import { payday, staffDay } from './staff.js';
import { weatherAt } from './weather.js';
import { ATTRACTION_KINDS, STAND_KINDS, countKinds, crowdClosed, crowdDay, crowdHour, crowdOf, dayHappiness, normalizePrices, visitorMood } from './visitors.js';

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const OPEN_HOURS = HOURS.close - HOURS.open;

/** A species' market price (economy.md §3.1). */
export const speciesPrice = (species) => ECONOMY.animalPrices[species] ?? ECONOMY.tierPrices[tierOf(species)];

// ---- Appeal, visitors, prices (economy.md §2) ---------------------------------------------------------------------

/** The zoo's average animal happiness, 0–100 (0 with no animals). */
export function averageHappiness(state) {
  if (!state.animals.length) return 0;
  return state.animals.reduce((s, a) => s + a.stats.happiness, 0) / state.animals.length;
}

/**
 * The zoo's appeal (economy.md §2.1): each species' tier appeal for its first animal, a quarter for each extra one,
 * 1.5× for babies, +15% per habitat level of the enclosure it's in, a little more or less for its traits (PRD §6.8:
 * playful and curious animals are fun to watch, shy ones hide); all times the average happiness.
 */
export function appealOf(state, minute = state.clock.minute) {
  const seen = new Set();
  let total = 0;
  for (const a of [...state.animals].sort((x, y) => x.id - y.id)) {
    const p = state.placements.find((q) => q.id === a.enclosure);
    const level = p ? (headOf(state, p).upgrade ?? 0) : 0;
    const first = !seen.has(a.species);
    seen.add(a.species);
    const baby = lifeStage(a, minute) === 'baby' ? ECONOMY.babyAppeal : 1;
    total += ECONOMY.appeal[tierOf(a.species)] * (first ? 1 : ECONOMY.extraAnimalAppeal) * baby * (1 + ECONOMY.upgradeAppeal * level) * traitAppeal(a);
  }
  return total * (averageHappiness(state) / 100);
}

/** How much visitors like an animal for its traits (PRD §6.8): 1 plus its traits' shares. */
export const traitAppeal = (a) => 1 + (a.traits ?? []).reduce((s, t) => s + (ECONOMY.traitAppeal[t] ?? 0), 0);

/**
 * What neglect takes off the fair fee (PRD §11.2): dirty enclosures (poop and dirt), litter on the paths, sick and
 * unhappy animals, and nowhere to buy food or drinks. Each reason with its cut (a share), biggest first.
 * @returns {{ factor: number, reasons: { id: 'dirty' | 'litter' | 'sick' | 'unhappy' | 'food' | 'drinks', cut: number }[] }}
 */
export function feeNeglect(state) {
  const N = ECONOMY.feeNeglect;
  const reasons = [];
  const add = (id, cut) => {
    if (cut > 0.005) reasons.push({ id, cut: Math.round(cut * 100) / 100 });
  };
  if (state.animals.length) {
    const homes = new Set(state.animals.map((a) => a.enclosure));
    const list = enclosuresOf(state).filter((p) => homes.has(p.id));
    const clean = list.length ? list.reduce((s, p) => s + p.care.cleanliness, 0) / list.length : 100;
    add('dirty', (N.dirty.cut * Math.max(0, N.dirty.below - clean)) / N.dirty.below);
    add('sick', Math.min(N.sick.cap, (N.sick.share * state.animals.filter((a) => a.illness).length) / state.animals.length));
    add('unhappy', (N.unhappy.cut * Math.max(0, N.unhappy.below - averageHappiness(state))) / N.unhappy.below);
    const c = crowdOf(state);
    add('litter', Math.min(N.litter.cap, (N.litter.perPiece * c.litter * 100) / Math.max(100, c.dayVisitors)));
    const n = countKinds(state);
    const sells = (need) => Object.entries(ECONOMY.stands).some(([kind, st]) => st.need === need && n[kind]);
    if (c.dayVisitors >= N.standsFrom && !sells('hunger')) add('food', N.food);
    if (c.dayVisitors >= N.standsFrom && !sells('thirst')) add('drinks', N.drinks);
  }
  reasons.sort((a, b) => b.cut - a.cut);
  return { factor: Math.max(0, 1 - reasons.reduce((s, r) => s + r.cut, 0)), reasons };
}

/**
 * The fair entrance fee in whole coins (economy.md §2.3): it rises with appeal (rare and happy animals) and a little
 * with reputation; neglect lowers it (`feeNeglect`).
 */
export const fairFee = (state, appeal = appealOf(state), neglect = feeNeglect(state).factor) =>
  Math.round((ECONOMY.feeBase + ECONOMY.feeSlope * Math.sqrt(appeal)) * (1 + (ECONOMY.feeReputation * ((state.reputation ?? 50) - 50)) / 50) * neglect);

/** The entrance fee at a slider step (0 very cheap … 4 expensive). */
export const feeAt = (state, step = priceStep(state), appeal = appealOf(state)) =>
  Math.max(1, Math.round(fairFee(state, appeal) * ECONOMY.priceSteps[step].price));

export const priceStep = (state) => state.prices?.entrance ?? ECONOMY.fairStep;

/** Visitors a day (economy.md §2.2) at a price step: appeal, reputation, the price and today's weather. */
export function visitorsPerDay(state, step = priceStep(state), appeal = appealOf(state), weather = weatherAt(state)) {
  if (appeal <= 0) return 0;
  return ECONOMY.visitorK * appeal ** ECONOMY.visitorExp * (0.5 + state.reputation / 100) * ECONOMY.priceSteps[step].visitors * ECONOMY.weatherVisitors[weather];
}

/**
 * The live prediction under the price slider: visitors and the fee at every step, against today's step.
 * @returns {{ step: number, fee: number, visitors: number, change: number, happiness: number }[]}
 */
export function pricePrediction(state) {
  const appeal = appealOf(state);
  const now = visitorsPerDay(state, priceStep(state), appeal);
  return ECONOMY.priceSteps.map((s, step) => {
    const v = visitorsPerDay(state, step, appeal);
    return { step, fee: feeAt(state, step, appeal), visitors: Math.round(v), change: now > 0 ? Math.round((v / now - 1) * 100) : 0, happiness: s.happiness };
  });
}

/**
 * Sets a price's slider step (PRD §11.2): the entrance fee, one stand type's (`which` 'stands', `kind` its id) or one
 * attraction's tickets (`which` 'tickets').
 */
export function setPrice(state, step, which = 'entrance', kind = null) {
  const s = Math.round(step);
  if (!(s >= 0 && s < ECONOMY.priceSteps.length)) return { ok: false, reason: 'unknown' };
  if (which === 'entrance') {
    state.prices = { ...normalizePrices(state.prices), entrance: s };
    state.flags.feeSet = true;
    return { ok: true, step: s, fee: feeAt(state, s) };
  }
  const kinds = which === 'stands' ? STAND_KINDS : which === 'tickets' ? ATTRACTION_KINDS : [];
  if (!kinds.includes(kind)) return { ok: false, reason: 'unknown' };
  const prices = normalizePrices(state.prices);
  prices[which] = { ...prices[which], [kind]: s };
  state.prices = prices;
  return { ok: true, step: s };
}

/** Visitor happiness now (PRD §10.2): their needs, the prices, litter, landmarks and decorations (visitors.js). */
export const visitorHappiness = (state) => visitorMood(state).happiness;

// ---- Reputation (economy.md §6) -------------------------------------------------------------------------------------

/**
 * The zoo's cleanliness: the enclosures' average, less for litter on the paths (a point per 4 pieces per 100
 * visitors, up to 30).
 */
export function cleanlinessOf(state) {
  const list = enclosuresOf(state);
  const enclosures = list.length ? list.reduce((s, p) => s + p.care.cleanliness, 0) / list.length : 100;
  const c = crowdOf(state);
  const litter = Math.min(30, (c.litter * 25) / Math.max(100, c.dayVisitors));
  return clamp(enclosures - litter);
}

/** Species variety and rarity, 0–100: a point per species plus a quarter per tier above the first. */
export function varietyOf(state) {
  const species = [...new Set(state.animals.map((a) => a.species))];
  const points = species.reduce((s, sp) => s + 1 + ECONOMY.varietyTierBonus * (tierOf(sp) - 1), 0);
  return 100 * (1 - Math.exp(-points / ECONOMY.varietyScale));
}

/** Animal welfare, 0–100: each animal's happiness or health, whichever is lower, on average. */
export function welfareOf(state) {
  if (!state.animals.length) return 50;
  return state.animals.reduce((s, a) => s + Math.min(a.stats.happiness, a.stats.health), 0) / state.animals.length;
}

/** What preventable deaths in the last year cost, fading out over that year. */
export function deathPenalty(state, minute) {
  const year = DAYS_PER_YEAR * MINUTES_PER_DAY;
  return state.remembered
    .filter((r) => r.cause !== 'old-age' && minute - r.died < year)
    .reduce((s, r) => s + ECONOMY.deathPenalty * (1 - (minute - r.died) / year), 0);
}

/** Boosts from conservation projects and transfers in the last year, fading out over it. */
export function boostOf(state, minute) {
  const year = DAYS_PER_YEAR * MINUTES_PER_DAY;
  return progressOf(state).boosts.filter((b) => minute - b.minute < year).reduce((s, b) => s + b.rep * (1 - (minute - b.minute) / year), 0);
}

/**
 * What reputation heads for, and each driver (0–100) for the statistics page.
 * @returns {{ target: number, drivers: { id: string, value: number }[] }}
 */
export function reputationTarget(state, minute = state.clock.minute) {
  const w = ECONOMY.reputationWeights;
  const parts = {
    welfare: welfareOf(state),
    visitors: visitorHappiness(state),
    variety: varietyOf(state),
    cleanliness: cleanlinessOf(state),
    inspection: state.inspection ?? ECONOMY.inspectionDefault,
  };
  const deaths = deathPenalty(state, minute);
  let target = Object.entries(w).reduce((s, [k, k1]) => s + k1 * parts[k], 0) - deaths + boostOf(state, minute);
  if (state.coins < 0) target -= ECONOMY.debtPenalty;
  const drivers = Object.keys(w).map((id) => ({ id, value: Math.round(parts[id]) }));
  drivers.splice(4, 0, { id: 'deaths', value: Math.round(clamp(100 - deaths * 10)) });
  return { target: clamp(target), drivers };
}

/** Reputation moves at most a point a day toward its target. */
export function stepReputation(state, minute) {
  const { target } = reputationTarget(state, minute);
  const step = ECONOMY.reputationStep;
  state.reputation = clamp(state.reputation + Math.max(-step, Math.min(step, target - state.reputation)));
  return state.reputation;
}

/** A reputation boost now that also counts in the target for a year (conservation, transfers). */
export function boostReputation(state, rep, minute) {
  state.reputation = clamp(state.reputation + rep);
  progressOf(state).boosts.push({ minute, rep });
}

// ---- Loans, exchange, the zoo's value (economy.md §3.9, §4.3) ----------------------------------------------------

/** What the zoo is worth: enclosures with their upgrades, and the animals at market price. */
export function zooValue(state) {
  let v = 0;
  for (const p of state.placements) {
    if (p.kind !== 'enclosure') continue;
    const price = ECONOMY.enclosureCoins[p.size];
    v += price;
    for (let i = 0; i < (p.upgrade ?? 0); i++) v += price * ECONOMY.upgradeFactors[i];
  }
  for (const a of state.animals) v += speciesPrice(a.species);
  return Math.round(v);
}

/** How much the bank lends in all (economy.md §3.9: 5,000 + 20% of the zoo's value). */
export const loanLimit = (state) => Math.floor((ECONOMY.loanBase + ECONOMY.loanShare * zooValue(state)) / ECONOMY.loanStep) * ECONOMY.loanStep;

/** Borrows from the bank, up to the limit. */
export function borrow(state, amount) {
  const room = loanLimit(state) - (state.loan ?? 0);
  const n = Math.round(amount);
  if (!(n > 0)) return { ok: false, reason: 'unknown' };
  if (n > room) return { ok: false, reason: 'limit', room };
  state.loan = (state.loan ?? 0) + n;
  state.coins += n;
  return { ok: true, loan: state.loan };
}

/** Pays back some or all of the loan; any time, no fee. */
export function repay(state, amount) {
  const n = Math.min(Math.round(amount), state.loan ?? 0);
  if (!(n > 0)) return { ok: false, reason: 'unknown' };
  if (state.coins < n) return { ok: false, reason: 'coins' };
  state.loan -= n;
  state.coins -= n;
  return { ok: true, loan: state.loan };
}

/** Exchanges stars for coins at the fixed rate; coins never buy stars. */
export function exchangeStars(state, stars) {
  const n = Math.round(stars);
  if (!(n > 0)) return { ok: false, reason: 'unknown' };
  if (state.stars < n) return { ok: false, reason: 'stars' };
  state.stars -= n;
  earn(state, 'exchange', n * ECONOMY.starToCoins);
  return { ok: true, coins: n * ECONOMY.starToCoins };
}

// ---- The storehouse (PRD §6.4) --------------------------------------------------------------------------------------

export const storeCapacity = (state) => ECONOMY.storeCapacity + ECONOMY.storeStep * (state.store.level ?? 0);
export const storeUsed = (state) => Object.values(state.store.food).reduce((s, n) => s + n, 0);
export const storeRoom = (state) => Math.max(0, storeCapacity(state) - storeUsed(state));

/** The next storehouse upgrade: its price and the level it needs, or null when there are no more. */
export function storeUpgrade(state) {
  const i = state.store.level ?? 0;
  if (i >= ECONOMY.storeUpgrades.length) return null;
  return { price: ECONOMY.storeUpgrades[i], level: ECONOMY.storeUnlock[i], capacity: storeCapacity(state) + ECONOMY.storeStep };
}

export function upgradeStore(state) {
  const up = storeUpgrade(state);
  if (!up) return { ok: false, reason: 'max' };
  if ((state.level ?? 1) < up.level) return { ok: false, reason: 'locked', level: up.level };
  if (state.coins < up.price) return { ok: false, reason: 'coins', cost: up.price };
  spend(state, 'building', up.price);
  state.store.level = (state.store.level ?? 0) + 1;
  return { ok: true, cost: up.price, capacity: storeCapacity(state) };
}

/** Stored food spoils slowly: a small share of each stock a day (fractions carry over). */
export function spoilFood(state) {
  const carry = (state.store.spoil ??= {});
  const lost = {};
  for (const [food, n] of Object.entries(state.store.food)) {
    if (!(n > 0)) continue;
    carry[food] = (carry[food] ?? 0) + n * ECONOMY.storeSpoil;
    const k = Math.min(n, Math.floor(carry[food]));
    if (k > 0) {
      state.store.food[food] = n - k;
      carry[food] -= k;
      lost[food] = k;
    }
  }
  return lost;
}

// ---- Conservation (PRD §11.9) ----------------------------------------------------------------------------------------

export const projectCost = (state) => ECONOMY.conservationCost * (state.level ?? 1);

export function canFund(state, id) {
  const cost = projectCost(state);
  if (!ECONOMY.projects.some((p) => p.id === id)) return { ok: false, reason: 'unknown', cost };
  if (!isUnlocked(state, 'conservation')) return { ok: false, reason: 'locked', cost, level: ECONOMY.conservationUnlock };
  if (state.coins < cost) return { ok: false, reason: 'coins', cost };
  return { ok: true, cost };
}

/** Funds a project: coins only, for reputation and the Conservation Star (never stars, PRD §11.9). */
export function fundProject(state, id, minute = state.clock.minute) {
  const can = canFund(state, id);
  if (!can.ok) return can;
  spend(state, 'conservation', can.cost);
  const pr = progressOf(state);
  pr.projects[id] = (pr.projects[id] ?? 0) + 1;
  pr.year.projects++;
  boostReputation(state, ECONOMY.conservationRep, minute);
  return { ok: true, cost: can.cost, times: pr.projects[id] };
}

export const projectsFunded = (state) => Object.values(progressOf(state).projects).reduce((s, n) => s + n, 0);

// ---- The clock's work ------------------------------------------------------------------------------------------------

/** Each open hour, a tenth of the day's visitors come in and pay the entrance fee. */
export function hourEconomy(state, hour) {
  const minute = hour * 60;
  if (!isZooOpen(minute)) {
    crowdClosed(state);
    return [];
  }
  const appeal = appealOf(state, minute);
  const perHour = visitorsPerDay(state, priceStep(state), appeal, weatherAt(state, minute)) / OPEN_HOURS + (state.ledger.carry ?? 0);
  const come = Math.floor(perHour);
  state.ledger.carry = perHour - come;
  if (come) {
    state.ledger.today.visitors += come;
    earn(state, 'tickets', come * feeAt(state, priceStep(state), appeal));
  }
  // The crowd: stands, litter, toilets, happiness and incidents (visitors.js).
  return crowdHour(state, hour, come);
}

/** Monthly upkeep of the facilities, decorations and landmarks (economy.md §3.6). */
export function piecesUpkeep(state) {
  let coins = 0;
  for (const [kind, n] of Object.entries(countKinds(state))) {
    const f = ECONOMY.facilities[kind] ?? ECONOMY.decorations[kind] ?? ECONOMY.seasonal[kind];
    if (f && kind !== 'storehouse') coins += f.upkeep * n;
  }
  return coins;
}

/**
 * The daily bookkeeping at midnight: upkeep, food spoiling, reputation, the happy-zoo star, and the day's record.
 * @returns {object[]} events
 */
export function dayEconomy(state, day) {
  const minute = day * MINUTES_PER_DAY;
  const events = [];
  let upkeep = 0;
  for (const p of state.placements) if (p.kind === 'enclosure') upkeep += ECONOMY.enclosureUpkeep[p.size];
  spend(state, 'upkeep', upkeep);
  const spoiled = spoilFood(state);
  if (Object.keys(spoiled).length) events.push({ type: 'spoiled', food: spoiled });
  stepReputation(state, minute);

  // The happy-zoo star: every animal at or above the threshold that day (on every `happyStarDays`-th such day).
  const pr = progressOf(state);
  const happy = state.animals.length > 0 && state.animals.every((a) => a.stats.happiness >= ECONOMY.happyThreshold);
  if (happy) {
    pr.happyDays++;
    pr.happyStreak++;
    if (pr.happyDays % ECONOMY.happyStarDays === 0) {
      state.stars += ECONOMY.happyStars;
      events.push({ type: 'happy-star', stars: ECONOMY.happyStars });
    }
  } else pr.happyStreak = 0;

  // The day's record, and the year's for the awards.
  const visitors = state.ledger.today.visitors;
  pr.bestVisitors = Math.max(pr.bestVisitors, visitors);
  const y = (pr.year ??= newYear());
  y.days++;
  y.happiness += averageHappiness(state);
  y.visitors += visitors;
  y.cleanliness += cleanlinessOf(state);
  closeDay(state, day - 1, dayHappiness(state));
  crowdDay(state, visitors);
  staffDay(state);
  return events;
}

/**
 * The monthly bookkeeping: the facilities' upkeep and loan interest for the month that ended go into its books;
 * then payday for the staff (PRD §9) opens the new month.
 */
export function monthEconomy(state, month) {
  const interest = Math.round((state.loan ?? 0) * ECONOMY.loanInterest);
  spend(state, 'loan', interest);
  spend(state, 'upkeep', piecesUpkeep(state));
  closeMonth(state, month - 1);
  crowdOf(state).sales = {};
  const events = payday(state, month * DAYS_PER_MONTH * MINUTES_PER_DAY);
  if (interest) events.unshift({ type: 'interest', coins: interest });
  return events;
}

/** XP and its level-ups, as events. */
export function gainXp(state, xp, why) {
  if (!(xp > 0)) return [];
  return [{ type: 'xp', xp, why }, ...addXp(state, xp)];
}

/** Daily need of each food across the zoo (portions), for "lasts N days". */
export function zooFoodNeed(state) {
  const need = {};
  for (const a of state.animals) need[NEEDS[a.species].food] = (need[NEEDS[a.species].food] ?? 0) + NEEDS[a.species].portions;
  return need;
}
