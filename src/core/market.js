// The animal market (PRD §11.5, §11.7, §8): listings from partner zoos that refresh weekly, picked from the seed and
// the week (nothing generated is stored, only what was bought); locked silhouettes for species still to unlock or not
// built yet ("Coming soon"); buying into an enclosure; selling animals for coins and transferring them to partner zoos
// for stars and reputation.

import { ECONOMY } from '../data/economy.js';
import { ANIMAL_NAMES, NEEDS } from '../data/animals.js';
import { SPECIES } from '../data/species.js';
import { ageYears, compatibility, createAnimal, lifeStage, rollTraits, tierOf } from './animals.js';
import { headOf, isHouse } from './enclosure.js';
import { boostReputation, speciesPrice } from './economy.js';
import { earn, spend } from './ledger.js';
import { isBuilt, noteSpecies, progressOf, speciesLevel } from './progression.js';
import { createRng, hashString } from './rng.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from './time.js';
import { residentsOf } from './needs.js';

/** Partner zoos the animals come from (`zoo.partner.N` in the strings). */
export const PARTNERS = 5;

/** The market week of a minute: listings change every `marketDays` days. */
export const marketWeek = (minute) => Math.floor(minute / (ECONOMY.marketDays * MINUTES_PER_DAY));

/** Days until the next refresh. */
export const daysToRefresh = (minute) => {
  const next = (marketWeek(minute) + 1) * ECONOMY.marketDays * MINUTES_PER_DAY;
  return Math.max(1, Math.ceil((next - minute) / MINUTES_PER_DAY));
};

/**
 * @typedef {{ id: string, species: string, sex: 'male' | 'female', name: string, stage: 'juvenile' | 'adult',
 *   years: number, health: number, traits: string[], price: number, from: string, bought: boolean }} Listing
 * @typedef {{ species: string, level: number, coming: boolean }} LockedListing
 */

/** Species the market sells at a level: built and unlocked. */
const forSale = (level) => SPECIES.filter((s) => isBuilt(s.id) && speciesLevel(s.id) <= level).map((s) => s.id);

/**
 * Starts a new market week: the level and whether the tutorial runs are stored then (not the listings), so the
 * week's listings and their ids stay put while the zoo levels up or the tutorial ends. Run every hour (zoo.js) and
 * before buying.
 */
export function rollMarket(state, minute = state.clock.minute) {
  const week = marketWeek(minute);
  if (state.market?.week === week && typeof state.market.level === 'number') return state.market;
  const bought = state.market?.week === week ? state.market.bought ?? [] : [];
  state.market = { week, bought, level: state.level ?? 1, tutorial: state.flags?.tutorial === 'active' };
  return state.market;
}

/**
 * This week's listings. While the tutorial runs, the first two are a goat pair (PRD §15.1: "buy a goat").
 * @returns {{ week: number, listings: Listing[], locked: LockedListing[], refreshDays: number }}
 */
export function marketOf(state, minute = state.clock.minute) {
  const week = marketWeek(minute);
  const rng = createRng(hashString(`${state.seed}:market:${week}`));
  // The week's stored level and tutorial (rollMarket); before the week has rolled, today's.
  const stored = state.market?.week === week && typeof state.market.level === 'number' ? state.market : null;
  const pool = forSale(stored ? stored.level : state.level ?? 1);
  const tutorial = stored ? stored.tutorial : state.flags?.tutorial === 'active';
  const bought = state.market?.week === week ? state.market.bought : [];
  const picks = [];
  if (tutorial) picks.push(['domestic-goat', 'female'], ['domestic-goat', 'male']);
  while (picks.length < ECONOMY.marketListings && pool.length) {
    // Rarer species turn up less often.
    const weights = pool.map((s) => 1 / tierOf(s));
    let r = rng.next() * weights.reduce((a, b) => a + b, 0);
    let i = 0;
    while (r > weights[i] && i < pool.length - 1) r -= weights[i++];
    picks.push([pool[i], rng.next() < 0.5 ? 'female' : 'male']);
  }
  // Names from the seed and the week, none twice on one list (they don't shift as the zoo changes).
  const nr = createRng(hashString(`${state.seed}:market-names:${week}`));
  const names = [...ANIMAL_NAMES];
  for (let i = names.length - 1; i > 0; i--) {
    const j = nr.int(0, i);
    [names[i], names[j]] = [names[j], names[i]];
  }
  // The species the zoo is waiting for are always on the list, each as an extra listing after the week's draw (its id
  // is the species, so it stays put): the active goals' "Get a …" species and the newly unlocked ones, while the zoo
  // has none of them (`wantedSpecies`). Without this a new species could stay missing for weeks.
  const regular = new Set(picks.map(([species]) => species));
  for (const species of wantedSpecies(state, stored ? stored.level : state.level ?? 1, week)) {
    if (regular.has(species)) continue;
    const sex = hashString(`${state.seed}:wanted-sex:${week}:${species}`) % 2 ? 'female' : 'male';
    picks.push([species, sex, `${week}:${species}`]);
  }
  const listings = picks.map(([species, sex, extraId], i) => {
    const id = extraId ?? `${week}:${i}`;
    const lr = createRng(hashString(`${state.seed}:listing:${id}`));
    const n = NEEDS[species];
    const adult = lr.next() < 0.6;
    const years = adult ? n.maturity + lr.next() * Math.max(0.5, n.lifespan * 0.5 - n.maturity) : n.maturity * (0.5 + lr.next() * 0.4);
    const health = Math.round(75 + lr.next() * 25);
    const price = Math.round((speciesPrice(species) * (adult ? 1 : 1.1)) / 5) * 5;
    return {
      id,
      species,
      sex,
      // An extra listing's name comes from past the week's draw, by its species, so it doesn't shift either.
      name: extraId ? names[ECONOMY.marketListings + (hashString(species) % (names.length - ECONOMY.marketListings))] : names[i % names.length],
      stage: adult ? 'adult' : 'juvenile',
      years: Math.round(years * 10) / 10,
      health,
      traits: rollTraits(lr),
      price,
      from: `zoo.partner.${lr.int(1, PARTNERS)}`,
      bought: bought.includes(id),
    };
  });
  return { week, listings, locked: lockedListings(state), refreshDays: daysToRefresh(minute) };
}

/**
 * Species the market lists on top of the week's draw: those the active goals ask for, those unlocked since the week
 * began (`weekLevel`) and those unlocked at the zoo's level, that are built, unlocked now and not in the zoo; and any of
 * this week's extra listings already bought, so they stay on the list as sold.
 */
export function wantedSpecies(state, weekLevel, week = marketWeek(state.clock.minute)) {
  const level = state.level ?? 1;
  const bought = state.market?.week === week ? state.market.bought ?? [] : [];
  const out = new Set();
  const goals = state.progress?.goals ?? [];
  for (const g of goals) if (g.kind === 'own' && g.params?.species) out.add(g.params.species);
  // (Level 1's species are the whole of the first weeks' draw, so they need no extras.)
  for (const s of SPECIES) if (speciesLevel(s.id) > weekLevel || (level > 1 && speciesLevel(s.id) === level)) out.add(s.id);
  const forSaleNow = (id) => isBuilt(id) && speciesLevel(id) <= level && NEEDS[id];
  const wanted = [...out].filter((id) => forSaleNow(id) && !state.animals.some((a) => a.species === id));
  for (const id of bought) {
    const sp = id.slice(String(week).length + 1);
    if (SPECIES_IDS.has(sp) && !wanted.includes(sp)) wanted.push(sp);
  }
  return wanted.sort();
}

const SPECIES_IDS = new Set(SPECIES.map((s) => s.id));

/** Silhouettes in the market: the next species to unlock, and one that isn't built yet ("Coming soon", PRD §8). */
export function lockedListings(state) {
  const level = state.level ?? 1;
  const next = SPECIES.filter((s) => isBuilt(s.id) && speciesLevel(s.id) > level).sort((a, b) => speciesLevel(a.id) - speciesLevel(b.id));
  const coming = SPECIES.filter((s) => !isBuilt(s.id) && speciesLevel(s.id) <= Math.max(level, 5) + 6);
  const out = next.slice(0, ECONOMY.marketLocked - 1).map((s) => ({ species: s.id, level: speciesLevel(s.id), coming: false }));
  if (coming.length) {
    const c = coming[hashString(`${state.seed}:coming:${level}`) % coming.length];
    out.push({ species: c.id, level: speciesLevel(c.id), coming: true });
  }
  return out;
}

/**
 * How well a species would fit an enclosure: `never` (a species there it must never live with; refused), `house`
 * (Reptile House species only go in the house, and only they do; refused), or a soft fit: `good`, `biome` (another
 * biome: less happy), `crowded` (not enough room).
 * @returns {{ fit: 'good' | 'biome' | 'crowded' | 'never' | 'house', with?: string }}
 */
export function fitOf(state, species, enclosureId) {
  const p = headOf(state, state.placements.find((q) => q.id === enclosureId) ?? null);
  if (!p || p.kind !== 'enclosure') return { fit: 'never' };
  const sp = SPECIES.find((s) => s.id === species);
  const houseSpecies = sp?.biome === 'reptile-house';
  if (houseSpecies !== isHouse(p)) return { fit: 'house' };
  const there = residentsOf(state, p.id);
  const clash = there.find((a) => compatibility(a.species, species) === 'never');
  if (clash) return { fit: 'never', with: clash.species };
  if (sp && sp.biome !== p.biome) return { fit: 'biome' };
  return { fit: 'good' };
}

/**
 * Buys a listing into an enclosure.
 * @returns {{ ok: true, animal: object, events: object[] } | { ok: false, reason: string }}
 */
export function buyListing(state, listingId, enclosureId, minute = state.clock.minute) {
  rollMarket(state, minute);
  const m = marketOf(state, minute);
  const l = m.listings.find((x) => x.id === listingId);
  if (!l) return { ok: false, reason: 'gone' };
  if (l.bought) return { ok: false, reason: 'sold' };
  const p = headOf(state, state.placements.find((q) => q.id === enclosureId) ?? null);
  if (!p || p.kind !== 'enclosure') return { ok: false, reason: 'pick' };
  const fit = fitOf(state, l.species, p.id);
  if (fit.fit === 'never' || fit.fit === 'house') return { ok: false, reason: fit.fit };
  if (state.coins < l.price) return { ok: false, reason: 'coins' };
  spend(state, 'animals', l.price);
  const a = createAnimal(state, {
    species: l.species,
    sex: l.sex,
    enclosure: p.id,
    bornMinute: minute - Math.round(l.years * DAYS_PER_YEAR * MINUTES_PER_DAY),
    name: l.name,
    origin: 'market',
  });
  a.traits = [...l.traits];
  a.stats.health = l.health;
  state.market.bought.push(l.id);
  return { ok: true, animal: a, events: noteSpecies(state, l.species) };
}

// ---- Selling and transferring (PRD §11.7) ------------------------------------------------------------------------

/**
 * What an animal sells for (economy.md §3.1): base price × condition × age × 0.6.
 */
export function sellPrice(state, a, minute = state.clock.minute) {
  const [lo, hi] = ECONOMY.sellCondition;
  const condition = Math.min(hi, Math.max(lo, (a.stats.health + a.stats.happiness) / 200));
  return Math.round(speciesPrice(a.species) * condition * ECONOMY.sellAge[lifeStage(a, minute)] * ECONOMY.sellShare);
}

/** Stars and reputation for a transfer to a partner zoo (⌈tier ÷ 2⌉ stars, 1–3 reputation). */
export const transferReward = (species) => ({ stars: Math.ceil(tierOf(species) / 2), rep: ECONOMY.transferRep[tierOf(species)] });

/** The tutorial's sheep stays home while the tutorial runs (goals.js). */
const tutorialSheep = (state, a) => state.flags?.tutorial === 'active' && state.tutorial?.sheep === a.id;

/**
 * Whether an animal can leave (`how`: sold or transferred): not a baby with its mother, not on the loose, not the
 * tutorial's sheep while the tutorial runs; and only animals born in the zoo go to partner zoos (a bought one
 * passed on at once would turn coins into stars).
 * @param {'sell' | 'transfer'} [how]
 * @returns {{ ok: true, price: number, stars: number, rep: number } | { ok: false, reason: 'gone' | 'baby' | 'escaped' | 'tutorial' | 'bought', price: number, stars: number, rep: number }}
 */
export function canPart(state, id, minute = state.clock.minute, how = 'sell') {
  const a = state.animals.find((b) => b.id === id);
  if (!a) return { ok: false, reason: 'gone', price: 0, stars: 0, rep: 0 };
  const r = { price: sellPrice(state, a, minute), ...transferReward(a.species) };
  if (lifeStage(a, minute) === 'baby') return { ok: false, reason: 'baby', ...r };
  // Catch it first (PRD §13.2).
  if (a.escape) return { ok: false, reason: 'escaped', ...r };
  if (tutorialSheep(state, a)) return { ok: false, reason: 'tutorial', ...r };
  if (how === 'transfer' && a.origin !== 'born') return { ok: false, reason: 'bought', ...r };
  return { ok: true, ...r };
}

function leave(state, a) {
  state.animals = state.animals.filter((b) => b !== a);
  state.vetCalls = state.vetCalls.filter((c) => c.animal !== a.id);
  for (const b of state.animals) if (b.mate === a.id) b.mate = null;
}

/** Sells an animal to the market for coins. */
export function sellAnimal(state, id, minute = state.clock.minute) {
  const can = canPart(state, id, minute);
  if (!can.ok) return can;
  const a = state.animals.find((b) => b.id === id);
  leave(state, a);
  earn(state, 'animalSales', can.price);
  progressOf(state).sold++;
  return { ok: true, coins: can.price, species: a.species };
}

/** Transfers an animal to a partner zoo: no coins, but stars and reputation (the "good" option, PRD §11.7). */
export function transferAnimal(state, id, minute = state.clock.minute) {
  const can = canPart(state, id, minute, 'transfer');
  if (!can.ok) return can;
  const a = state.animals.find((b) => b.id === id);
  leave(state, a);
  state.stars += can.stars;
  boostReputation(state, can.rep, minute);
  progressOf(state).transfers++;
  return { ok: true, stars: can.stars, rep: can.rep, species: a.species };
}

/**
 * Moves an animal to another enclosure (the details panel's Move, PRD §6.3): refused where it must never live
 * (another species there it can't share with, or the wrong side of the Reptile House's walls).
 * The tutorial's sheep stays in her pen while the tutorial runs.
 * @returns {{ ok: true, fit: string } | { ok: false, reason: 'gone' | 'escaped' | 'tutorial' | 'same' | 'pick' | 'never' | 'house' }}
 */
export function moveAnimal(state, id, enclosureId) {
  const a = state.animals.find((b) => b.id === id);
  if (!a) return { ok: false, reason: 'gone' };
  if (a.escape) return { ok: false, reason: 'escaped' };
  if (tutorialSheep(state, a)) return { ok: false, reason: 'tutorial' };
  const p = headOf(state, state.placements.find((q) => q.id === enclosureId) ?? null);
  if (!p || p.kind !== 'enclosure') return { ok: false, reason: 'pick' };
  if (p.id === a.enclosure) return { ok: false, reason: 'same' };
  const f = fitOf(state, a.species, p.id);
  if (f.fit === 'never' || f.fit === 'house') return { ok: false, reason: f.fit };
  a.enclosure = p.id;
  return { ok: true, fit: f.fit };
}

/** Animals born in the zoo that are old enough to leave, for the shop's Animals section (PRD §11.5). */
export function bredForSale(state, minute = state.clock.minute) {
  return state.animals
    .filter((a) => a.origin === 'born' && lifeStage(a, minute) !== 'baby')
    .map((a) => ({ id: a.id, species: a.species, sex: a.sex, name: a.name, stage: lifeStage(a, minute), years: Math.floor(ageYears(a, minute)), ...canPart(state, a.id, minute) }));
}
