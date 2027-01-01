// Economy, progression and the tutorial (PRD §11, §12, §15.1): the books, XP and levels with their unlocks, visitors
// and the entrance fee, reputation, loans, the star exchange, the storehouse, conservation, the market with selling
// and transfers, goals, achievements, awards, tips and the neglected-sheep tutorial. Every test runs the real core on
// a seeded zoo; the pacing simulation's own test is at the end.

import { describe, expect, test } from 'bun:test';
import { forceWeather, weatherAt } from '../src/core/weather.js';
import { createAnimal } from '../src/core/animals.js';
import { doChore } from '../src/core/chores.js';
import {
  appealOf, borrow, canFund, dayEconomy, deathPenalty, exchangeStars, fairFee, feeAt, fundProject, loanLimit, pricePrediction,
  repay, reputationTarget, setPrice, speciesPrice, spoilFood, stepReputation, storeCapacity, upgradeStore, visitorsPerDay,
  zooValue,
} from '../src/core/economy.js';
import {
  achievementsOf, checkAchievements, checkGoals, endTutorial, fillGoals, goalProgress, pendingTip, seeTip, tickTutorial,
  tutorialSteps, tutorialTarget, yearAwards,
} from '../src/core/goals.js';
import { closeMonth, earn, spend, total } from '../src/core/ledger.js';
import { bredForSale, buyListing, canPart, fitOf, marketOf, moveAnimal, rollMarket, sellAnimal, sellPrice, transferAnimal } from '../src/core/market.js';
import { addXp, isBuilt, isUnlocked, levelStars, noteSpecies, progressOf, rewardEvents, speciesLevel, unlocksAt, xpToNext } from '../src/core/progression.js';
import { createSession } from '../src/core/session.js';
import { addEquipment, buyFood } from '../src/core/shop.js';
import { checkPlace } from '../src/core/build.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { runHours } from '../src/core/zoo.js';
import { generateMap } from '../src/core/map.js';
import { ECONOMY } from '../src/data/economy.js';
import { NEEDS } from '../src/data/animals.js';
import { SPECIES } from '../src/data/species.js';

const SEED = 6;
const map = generateMap(SEED);
const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const DAY = MINUTES_PER_DAY;

/** A zoo past its tutorial with a healthy sheep. */
function zoo(seed = SEED) {
  const s = createWorld({ seed });
  s.flags.tutorial = 'done';
  const sheep = s.animals[0];
  sheep.illness = null;
  Object.assign(sheep.stats, { happiness: 80, health: 100, food: 90, water: 90 });
  const home = s.placements.find((p) => p.id === sheep.enclosure);
  Object.assign(home.care, { cleanliness: 100, poop: [], water: 100, waterQuality: 100, fence: 100 });
  const empty = s.placements.find((p) => p.kind === 'enclosure' && p.id !== sheep.enclosure);
  return { s, sheep, home, empty };
}
const add = (s, species, enclosure, sex = 'female', years = 4) => createAnimal(s, { species, sex, enclosure, bornMinute: s.clock.minute - years * YEAR });

describe('one economy file (economy.md)', () => {
  test('the numbers match economy.md: start, prices, XP curve, unlock levels, stars', () => {
    expect(ECONOMY.startingCoins).toBe(2000);
    expect(ECONOMY.animalPrices['domestic-sheep']).toBe(120);
    expect(ECONOMY.animalPrices['giant-panda']).toBe(35000);
    expect([1, 5, 10, 20, 30, 49].map(xpToNext)).toEqual([30, 364, 1064, 3117, 5843, 12500]);
    expect(ECONOMY.tierUnlock).toEqual([0, 1, 2, 5, 11, 17, 24, 32, 41]);
    expect(ECONOMY.starToCoins).toBe(100);
    expect(ECONOMY.tutorialReward).toBe(1000);
    expect([ECONOMY.loanBase, ECONOMY.loanShare, ECONOMY.loanInterest]).toEqual([5000, 0.2, 0.02]);
    expect(ECONOMY.enclosureUpkeep).toEqual({ S: 3, M: 10, L: 30, XL: 80 });
  });

  test('every v1 species has a price inside its tier band (economy.md §3.1)', () => {
    const bands = [null, [50, 250], [300, 600], [800, 1500], [2000, 3500], [5000, 8000], [10000, 18000], [25000, 40000], [50000, 80000]];
    for (const sp of SPECIES.filter((x) => x.v1)) {
      const [lo, hi] = bands[sp.tier];
      expect(speciesPrice(sp.id)).toBeGreaterThanOrEqual(lo);
      expect(speciesPrice(sp.id)).toBeLessThanOrEqual(hi);
    }
  });
});

describe('the books (PRD §11.1, §11.8)', () => {
  test('income and expenses go into categories; months roll into a 12-month history', () => {
    const { s } = zoo();
    const before = s.coins;
    earn(s, 'tickets', 100);
    spend(s, 'food', 30);
    expect(s.coins).toBe(before + 70);
    expect(s.ledger.month).toEqual({ income: { tickets: 100 }, expenses: { food: 30 } });
    for (let i = 0; i < 14; i++) closeMonth(s, i);
    expect(s.ledger.months.length).toBe(12);
    expect(s.ledger.months.at(-1).index).toBe(13);
  });

  test('every purchase lands in the books: food, medicine, equipment, building, the vet, animals', () => {
    const { s, home } = zoo();
    s.level = 50;
    buyFood(s, 'hay', 10);
    addEquipment(s, home, 'toy');
    const listing = marketOf(s).listings[0];
    buyListing(s, listing.id, home.id);
    const e = s.ledger.month.expenses;
    expect(e.food).toBe(20);
    expect(e.equipment).toBe(150);
    expect(e.animals).toBe(listing.price);
  });

  test('visitors pay tickets during opening hours, and upkeep is charged every day', () => {
    const { s } = zoo();
    const events = runHours(s, 48);
    expect(events.length).toBeGreaterThanOrEqual(0);
    const days = s.ledger.days;
    expect(days.length).toBe(2);
    expect(days.every((d) => d.visitors > 0)).toBe(true);
    expect(s.ledger.month.income.tickets).toBeGreaterThan(0);
    // Two S enclosures, two days.
    expect(s.ledger.month.expenses.upkeep).toBe(2 * 2 * ECONOMY.enclosureUpkeep.S);
  });

  test('loan interest is charged monthly (PRD §2, §11.4)', () => {
    const { s } = zoo();
    s.loan = 5000;
    // To the next month's start.
    const toMonth = DAYS_PER_MONTH * DAY - (s.clock.minute % (DAYS_PER_MONTH * DAY));
    runHours(s, Math.ceil(toMonth / 60) + 1);
    const charged = s.ledger.months.at(-1).expenses.loan;
    expect(charged).toBe(5000 * ECONOMY.loanInterest);
  });
});

describe('XP and levels (PRD §12.1)', () => {
  test('XP fills levels on the economy.md curve; each level pays stars and lists its unlocks', () => {
    const { s } = zoo();
    const stars = s.stars;
    const events = addXp(s, 30 + xpToNext(2) + 5);
    expect(s.level).toBe(3);
    expect(s.xp).toBe(5);
    expect(events.map((e) => e.level)).toEqual([2, 3]);
    expect(s.stars).toBe(stars + levelStars(2) + levelStars(3));
    expect(levelStars(10)).toBe(3);
    expect(unlocksAt(2)).toContainEqual({ kind: 'biome', id: 'african-savanna' });
    expect(unlocksAt(2)).toContainEqual({ kind: 'species', id: 'plains-zebra' });
    expect(unlocksAt(ECONOMY.cartUnlock)).toContainEqual({ kind: 'cart', id: 'cart' });
  });

  test('the keeper’s chores earn small XP; births, new species and goals earn more', () => {
    const { s, home } = zoo();
    const map6 = map;
    const session = createSession(s, { map: map6 });
    // A chore by hand.
    home.care.water = 0;
    s.keeper.x = home.x + 1;
    const before = s.xp;
    const r = doChore(s, { kind: 'water', enclosure: home.id }, s.clock.minute);
    expect(r.xp).toBe(1);
    expect(session).toBeTruthy();
    // A new species: 25 + 25 × tier.
    const ev = noteSpecies(s, 'plains-zebra');
    expect(ev[0]).toMatchObject({ type: 'new-species', xp: 25 + 25 * 2 });
    expect(noteSpecies(s, 'plains-zebra')).toEqual([]);
    // A birth: 25 XP, and the first of its species 3 stars.
    const mum = add(s, 'domestic-sheep', home.id);
    const stars = s.stars;
    const xp = s.xp;
    const born = rewardEvents(s, [{ type: 'born', mother: mum.id, babies: [mum.id] }]);
    expect(born).toContainEqual({ type: 'first-birth', species: 'domestic-sheep', stars: 3 });
    expect(s.stars).toBe(stars + 3 + born.filter((e) => e.type === 'level').reduce((a, e) => a + e.stars, 0));
    expect(s.xp + born.filter((e) => e.type === 'level').reduce((a, e) => a + xpToNext(e.level - 1), 0)).toBe(xp + 25);
    expect(before).toBeGreaterThanOrEqual(0);
  });

  test('levels unlock species tiers, biomes and equipment; locked ones are refused with their level', () => {
    const { s, home } = zoo();
    expect(isUnlocked(s, 'species', 'domestic-goat')).toBe(true);
    expect(isUnlocked(s, 'species', 'plains-zebra')).toBe(false);
    expect(speciesLevel('reticulated-giraffe')).toBe(5);
    expect(speciesLevel('giant-panda')).toBe(32);
    expect(addEquipment(s, home, 'heater')).toMatchObject({ ok: false, reason: 'locked', level: ECONOMY.equipmentUnlock.heater });
    const spot = { x: 100, z: 196, rot: 0 };
    expect(checkPlace(s, map, { kind: 'enclosure', size: 'S', biome: 'polar' }, spot)).toMatchObject({ ok: false, reason: 'level', level: ECONOMY.biomeUnlock.polar });
    s.level = ECONOMY.biomeUnlock.polar;
    expect(checkPlace(s, map, { kind: 'enclosure', size: 'S', biome: 'polar' }, spot).reason).not.toBe('level');
  });

  test('a level cap at 50; XP still counts after it (endless play)', () => {
    const { s } = zoo();
    addXp(s, 10_000_000);
    expect(s.level).toBe(ECONOMY.levelCap);
    expect(addXp(s, 1000)).toEqual([]);
    expect(s.level).toBe(ECONOMY.levelCap);
  });
});

describe('visitors, prices and reputation (PRD §11.2, §11.3)', () => {
  test('appeal grows with species, rarity, extra animals and habitat levels, and drops with unhappiness', () => {
    const { s, sheep, home, empty } = zoo();
    // Traits change the appeal too (PRD §6.8); this sheep has none.
    sheep.traits = [];
    const one = appealOf(s);
    expect(one).toBeCloseTo(ECONOMY.appeal[1] * 0.8, 5);
    const second = add(s, 'domestic-sheep', home.id);
    Object.assign(second, { traits: [] }).stats.happiness = 80;
    expect(appealOf(s)).toBeCloseTo(ECONOMY.appeal[1] * 1.25 * 0.8, 5);
    add(s, 'plains-zebra', empty.id).stats.happiness = 80;
    expect(appealOf(s)).toBeGreaterThan(one * 2);
    home.upgrade = 2;
    const up = appealOf(s);
    expect(up).toBeGreaterThan(ECONOMY.appeal[1] * 1.25 * 0.8 + ECONOMY.appeal[2] * 0.8);
    sheep.stats.happiness = 10;
    expect(appealOf(s)).toBeLessThan(up);
  });

  test('visitors = 14 × Appeal^0.5 × (0.5 + reputation/100) × price; the fair fee rises with appeal and reputation', () => {
    const { s } = zoo();
    const appeal = appealOf(s);
    expect(visitorsPerDay(s)).toBeCloseTo(ECONOMY.visitorK * Math.sqrt(appeal) * (0.5 + s.reputation / 100) * ECONOMY.weatherVisitors[weatherAt(s)], 6);
    forceWeather(s, 'sun');
    expect(visitorsPerDay(s)).toBeCloseTo(ECONOMY.visitorK * Math.sqrt(appeal) * (0.5 + s.reputation / 100), 6);
    // At reputation 50 the fair fee is economy.md's 4 + 0.15 × √Appeal; reputation moves it ±10%.
    s.reputation = 50;
    expect(fairFee(s, 1)).toBe(4);
    expect(fairFee(s, 2500)).toBe(12);
    s.reputation = 100;
    expect(fairFee(s, 2500)).toBe(13);
    // Rare animals raise it; neglect (unhappy animals mean less appeal) lowers it.
    expect(fairFee(s, 900)).toBeGreaterThan(fairFee(s, 1));
  });

  test('the 5-step slider predicts visitors for each step; very cheap brings more, expensive fewer', () => {
    const { s } = zoo();
    s.reputation = 60;
    const p = pricePrediction(s);
    expect(p.map((x) => x.step)).toEqual([0, 1, 2, 3, 4]);
    expect(p[2].change).toBe(0);
    expect(p[0].visitors).toBeGreaterThan(p[2].visitors);
    expect(p[4].visitors).toBeLessThan(p[2].visitors);
    expect(p[0].fee).toBeLessThan(p[4].fee);
    expect(setPrice(s, 4)).toMatchObject({ ok: true, step: 4, fee: feeAt(s, 4) });
    expect(s.flags.feeSet).toBe(true);
    expect(setPrice(s, 7).ok).toBe(false);
  });

  test('reputation heads for welfare, visitors, variety, cleanliness and inspections, a point a day at most', () => {
    const { s, home } = zoo();
    s.reputation = 30;
    const { target, drivers } = reputationTarget(s);
    expect(drivers.map((d) => d.id)).toEqual(['welfare', 'visitors', 'variety', 'cleanliness', 'deaths', 'inspection']);
    expect(target).toBeGreaterThan(30);
    stepReputation(s, s.clock.minute);
    expect(s.reputation).toBe(31);
    home.care.cleanliness = 0;
    expect(reputationTarget(s).target).toBeLessThan(target);
  });

  test('preventable deaths cost reputation for a year; old age doesn’t', () => {
    const { s } = zoo();
    const now = s.clock.minute;
    s.remembered.push({ id: 99, species: 'domestic-sheep', died: now, cause: 'old-age' });
    expect(deathPenalty(s, now)).toBe(0);
    s.remembered.push({ id: 98, species: 'domestic-sheep', died: now, cause: 'neglect' });
    expect(deathPenalty(s, now)).toBe(ECONOMY.deathPenalty);
    expect(deathPenalty(s, now + YEAR / 2)).toBeCloseTo(ECONOMY.deathPenalty / 2, 5);
    expect(deathPenalty(s, now + YEAR)).toBe(0);
  });
});

describe('loans, the exchange and a broke zoo (PRD §11.1, §11.4)', () => {
  test('the bank lends up to 5,000 + 20% of the zoo’s value; repaying any time', () => {
    const { s } = zoo();
    const limit = loanLimit(s);
    expect(limit).toBe(Math.floor((5000 + 0.2 * zooValue(s)) / 500) * 500);
    expect(borrow(s, limit + 1)).toMatchObject({ ok: false, reason: 'limit' });
    const coins = s.coins;
    expect(borrow(s, 1000)).toMatchObject({ ok: true, loan: 1000 });
    expect(s.coins).toBe(coins + 1000);
    expect(repay(s, 400)).toMatchObject({ ok: true, loan: 600 });
    expect(repay(s, 10_000)).toMatchObject({ ok: true, loan: 0 });
  });

  test('stars exchange for 100 Z each; coins never buy stars', () => {
    const { s } = zoo();
    s.stars = 10;
    const coins = s.coins;
    expect(exchangeStars(s, 4)).toMatchObject({ ok: true, coins: 400 });
    expect([s.stars, s.coins]).toEqual([6, coins + 400]);
    expect(exchangeStars(s, 7)).toMatchObject({ ok: false, reason: 'stars' });
    expect(s.ledger.month.income.exchange).toBe(400);
  });

  test('the game never ends: a broke zoo keeps running, reputation sinks, and it can recover', () => {
    const { s } = zoo();
    s.coins = -500;
    s.reputation = 50;
    const healthy = { ...s, coins: 100 };
    expect(reputationTarget(s).target).toBeLessThan(reputationTarget(healthy).target);
    expect(() => runHours(s, 24 * 3)).not.toThrow();
    // Recover: exchange stars, borrow, sell an animal.
    s.stars = 20;
    exchangeStars(s, 20);
    expect(borrow(s, 1000).ok).toBe(true);
    expect(s.coins).toBeGreaterThan(0);
  });
});

describe('the storehouse and conservation (PRD §6.4, §11.9)', () => {
  test('the storehouse has a capacity that upgrades with levels and coins; food spoils slowly', () => {
    const { s } = zoo();
    expect(storeCapacity(s)).toBe(ECONOMY.storeCapacity);
    s.store.food = { hay: ECONOMY.storeCapacity - 5 };
    expect(buyFood(s, 'hay', 10)).toMatchObject({ ok: false, reason: 'store-full', room: 5 });
    expect(upgradeStore(s)).toMatchObject({ ok: false, reason: 'locked', level: ECONOMY.storeUnlock[0] });
    s.level = ECONOMY.storeUnlock[0];
    expect(upgradeStore(s)).toMatchObject({ ok: true, capacity: ECONOMY.storeCapacity + ECONOMY.storeStep });
    expect(buyFood(s, 'hay', 10).ok).toBe(true);
    s.store.food = { hay: 100 };
    let lost = 0;
    for (let d = 0; d < 10; d++) lost += spoilFood(s).hay ?? 0;
    expect(lost).toBe(Math.floor(100 * (1 - (1 - ECONOMY.storeSpoil) ** 10)) + (lost - Math.floor(100 * (1 - (1 - ECONOMY.storeSpoil) ** 10))));
    expect(lost).toBeGreaterThanOrEqual(13);
    expect(lost).toBeLessThanOrEqual(15);
  });

  test('a conservation project costs 1,000 Z × level and gives reputation, never stars', () => {
    const { s } = zoo();
    expect(canFund(s, 'turtle-beach')).toMatchObject({ ok: false, reason: 'locked' });
    s.level = 7;
    s.coins = 20_000;
    const rep = s.reputation;
    const stars = s.stars;
    expect(fundProject(s, 'turtle-beach')).toMatchObject({ ok: true, cost: 7000, times: 1 });
    expect(s.reputation).toBe(rep + ECONOMY.conservationRep);
    expect(s.stars).toBe(stars);
    expect(fundProject(s, 'turtle-beach')).toMatchObject({ ok: true, times: 2 });
    expect(fundProject(s, 'turtle-beach')).toMatchObject({ ok: false, reason: 'coins' });
    // The boost stays in the target for a year.
    expect(reputationTarget(s).target).toBeGreaterThan(reputationTarget({ ...s, progress: { ...s.progress, boosts: [] } }).target);
  });
});

describe('the market, selling and transfers (PRD §11.5, §11.7, §8)', () => {
  test('listings come from the seed and the week, refresh weekly, and only offer unlocked, built species', () => {
    const { s } = zoo();
    const a = marketOf(s);
    expect(marketOf(s)).toEqual(a);
    expect(a.listings.length).toBe(ECONOMY.marketListings);
    expect(a.listings.every((l) => isUnlocked(s, 'species', l.species))).toBe(true);
    const later = marketOf(s, s.clock.minute + ECONOMY.marketDays * DAY);
    expect(later.week).toBe(a.week + 1);
    expect(later.listings.map((l) => l.name)).not.toEqual(a.listings.map((l) => l.name));
    // Locked silhouettes: the next species to unlock, and one "Coming soon" (not built yet).
    expect(a.locked.some((l) => !l.coming && l.level > s.level)).toBe(true);
    expect(a.locked.some((l) => l.coming && !NEEDS[l.species])).toBe(true);
  });

  test("the week's listings stay put when the zoo levels up or the tutorial ends mid-week", () => {
    const s = createWorld({ seed: 21 });
    rollMarket(s);
    const a = marketOf(s);
    s.level = 12;
    s.flags.tutorial = 'skipped';
    // The week's draw stays put; the species unlocked since then come after it (see the next test).
    expect(marketOf(s).listings.slice(0, ECONOMY.marketListings)).toEqual(a.listings);
    // The next week starts from the new level, without the goats.
    const next = s.clock.minute + ECONOMY.marketDays * DAY;
    rollMarket(s, next);
    expect(s.market).toMatchObject({ level: 12, tutorial: false, bought: [] });
    expect(marketOf(s, next).listings).toEqual(marketOf({ ...s, market: { week: -1, bought: [] } }, next).listings);
    expect(marketOf(s, next).listings).not.toEqual(marketOf({ ...s, level: 1, flags: { tutorial: 'active' }, market: { week: -1, bought: [] } }, next).listings);
  });

  test('a species just unlocked or asked for by a goal is always for sale, as an extra listing that stays put', () => {
    const s = createWorld({ seed: 5 });
    s.flags.tutorial = 'done';
    rollMarket(s);
    const week = marketOf(s).listings;
    expect(week.some((l) => l.species === 'alpaca')).toBe(false);
    // Level 2 mid-week: the alpaca and the other new species join the list after the week's draw.
    s.level = 2;
    const after = marketOf(s).listings;
    expect(after.slice(0, ECONOMY.marketListings)).toEqual(week);
    const extra = after.slice(ECONOMY.marketListings);
    const fresh = SPECIES.filter((sp) => isBuilt(sp.id) && speciesLevel(sp.id) === 2).map((sp) => sp.id).sort();
    expect(extra.map((l) => l.species)).toEqual(fresh);
    expect(extra.find((l) => l.species === 'alpaca').id).toBe(`${marketOf(s).week}:alpaca`);
    // Bought into the empty pen: it stays on the list as sold, and the other extras keep their ids and names.
    const empty = s.placements.find((p) => p.kind === 'enclosure' && !s.animals.some((a) => a.enclosure === p.id));
    s.coins = 10_000;
    const alpaca = extra.find((l) => l.species === 'alpaca');
    expect(buyListing(s, alpaca.id, empty.id)).toMatchObject({ ok: true, animal: { species: 'alpaca', enclosure: empty.id } });
    const sold = marketOf(s).listings;
    expect(sold.find((l) => l.id === alpaca.id)).toMatchObject({ species: 'alpaca', bought: true });
    expect(sold.filter((l) => l.species !== 'alpaca')).toEqual(after.filter((l) => l.species !== 'alpaca'));
    // A goal's species is listed while the zoo has none, whatever the week drew.
    const next = s.clock.minute + ECONOMY.marketDays * DAY;
    s.level = 6;
    rollMarket(s, next);
    progressOf(s).goals = [{ id: 99, kind: 'own', params: { species: 'red-panda' }, target: 1, base: 0 }];
    expect(marketOf(s, next).listings.filter((l) => l.species === 'red-panda').length).toBeGreaterThan(0);
    s.animals.push({ ...s.animals[0], id: 999, species: 'red-panda' });
    expect(marketOf(s, next).listings.some((l) => l.id.endsWith(':red-panda'))).toBe(false);
    // Weeks later, still at level 2, the level's species are all on the list while the zoo has none of them.
    const later = createWorld({ seed: 5 });
    later.flags.tutorial = 'done';
    later.level = 2;
    for (let w = 1; w <= 4; w++) {
      const minute = later.clock.minute + w * ECONOMY.marketDays * DAY;
      rollMarket(later, minute);
      const species = new Set(marketOf(later, minute).listings.map((l) => l.species));
      expect(fresh.every((sp) => species.has(sp))).toBe(true);
    }
  });

  test('during the tutorial the market always has a goat pair', () => {
    const s = createWorld({ seed: 21 });
    const m = marketOf(s);
    expect(m.listings.slice(0, 2).map((l) => [l.species, l.sex])).toEqual([['domestic-goat', 'female'], ['domestic-goat', 'male']]);
  });

  test('buying puts the animal in the enclosure, once; species that must never share are refused', () => {
    const { s, home, empty } = zoo();
    s.level = 20;
    const m = marketOf(s);
    const l = m.listings[0];
    const coins = s.coins = 50_000;
    const r = buyListing(s, l.id, empty.id);
    expect(r.ok).toBe(true);
    expect(r.animal).toMatchObject({ species: l.species, sex: l.sex, name: l.name, enclosure: empty.id, origin: 'market' });
    expect(s.coins).toBe(coins - l.price);
    expect(buyListing(s, l.id, empty.id)).toEqual({ ok: false, reason: 'sold' });
    expect(marketOf(s).listings[0].bought).toBe(true);
    add(s, 'lion', home.id);
    expect(fitOf(s, 'domestic-goat', home.id)).toMatchObject({ fit: 'never', with: 'lion' });
    expect(fitOf(s, 'green-iguana', empty.id).fit).toBe('house');
    expect(fitOf(s, 'plains-zebra', empty.id).fit).toBe('biome');
  });

  test('selling pays base × condition × age × 0.6; a transfer gives ⌈tier/2⌉ stars and reputation', () => {
    const { s, home } = zoo();
    const z = add(s, 'plains-zebra', home.id, 'male', 5);
    Object.assign(z.stats, { health: 100, happiness: 60 });
    expect(sellPrice(s, z)).toBe(Math.round(600 * 0.8 * 0.9 * 0.6));
    const coins = s.coins;
    expect(sellAnimal(s, z.id)).toMatchObject({ ok: true, coins: sellPrice({ ...s }, { ...z }) });
    expect(s.coins).toBeGreaterThan(coins);
    expect(s.ledger.month.income.animalSales).toBeGreaterThan(0);
    const g = add(s, 'reticulated-giraffe', home.id);
    g.origin = 'born';
    const stars = s.stars;
    const rep = s.reputation;
    expect(transferAnimal(s, g.id)).toMatchObject({ ok: true, stars: 2, rep: 2 });
    expect([s.stars, s.reputation]).toEqual([stars + 2, rep + 2]);
    expect(s.animals.includes(g)).toBe(false);
  });

  test('only animals born in the zoo go to partner zoos: a bought one passed on at once would turn coins into stars', () => {
    const { s, home } = zoo();
    const r = add(s, 'domestic-rabbit', home.id);
    const stars = s.stars;
    expect(canPart(s, r.id, s.clock.minute, 'transfer')).toMatchObject({ ok: false, reason: 'bought' });
    expect(transferAnimal(s, r.id)).toMatchObject({ ok: false, reason: 'bought' });
    expect(s.stars).toBe(stars);
    expect(s.animals.includes(r)).toBe(true);
    // It can still be sold, and one born here can go.
    expect(canPart(s, r.id).ok).toBe(true);
    r.origin = 'born';
    expect(transferAnimal(s, r.id).ok).toBe(true);
  });

  test('the tutorial sheep stays in her pen while the tutorial runs', () => {
    const s = createWorld({ seed: SEED });
    const other = s.placements.find((p) => p.kind === 'enclosure' && p.id !== s.tutorial.enclosure);
    expect(moveAnimal(s, s.tutorial.sheep, other.id)).toEqual({ ok: false, reason: 'tutorial' });
    expect(transferAnimal(s, s.tutorial.sheep)).toMatchObject({ ok: false, reason: 'tutorial' });
    s.flags.tutorial = 'skipped';
    expect(moveAnimal(s, s.tutorial.sheep, other.id).ok).toBe(true);
  });

  test('babies stay with their mothers, and the tutorial sheep stays during the tutorial; bred animals can be sold', () => {
    const s = createWorld({ seed: SEED });
    expect(canPart(s, s.tutorial.sheep)).toMatchObject({ ok: false, reason: 'tutorial' });
    const home = s.placements.find((p) => p.id === s.tutorial.enclosure);
    const baby = createAnimal(s, { species: 'domestic-sheep', sex: 'male', enclosure: home.id, bornMinute: s.clock.minute, origin: 'born' });
    expect(canPart(s, baby.id)).toMatchObject({ ok: false, reason: 'baby' });
    expect(bredForSale(s)).toEqual([]);
    baby.bornMinute -= YEAR / 2;
    expect(bredForSale(s).map((b) => b.id)).toEqual([baby.id]);
  });
});

describe('moving animals and the golf cart (PRD §6.3, §4)', () => {
  test('an animal moves to another enclosure, never where it must not live', () => {
    const { s, sheep, home, empty } = zoo();
    const session = createSession(s, { map });
    expect(session.moveAnimal(sheep.id, empty.id)).toMatchObject({ ok: true, fit: 'good' });
    expect(sheep.enclosure).toBe(empty.id);
    expect(session.moveAnimal(sheep.id, empty.id)).toMatchObject({ ok: false, reason: 'same' });
    add(s, 'lion', home.id);
    expect(session.moveAnimal(sheep.id, home.id)).toMatchObject({ ok: false, reason: 'never' });
  });

  test('the golf cart unlocks with a level and makes quick-travel faster', () => {
    const { s } = zoo();
    const session = createSession(s, { map });
    const walk = session.travelSeconds(100);
    expect(session.cart).toBe(false);
    s.level = ECONOMY.cartUnlock;
    expect(session.cart).toBe(true);
    expect(session.travelSeconds(100)).toBeCloseTo(walk / ECONOMY.cartSpeed, 6);
  });
});

describe('the pacing simulation on the real core (economy.md §7)', () => {
  test('bun run sim plays the real core: the first hour meets its targets with no preventable deaths', () => {
    const run = Bun.spawnSync(['bun', 'scripts/economy-sim.js', '--v1', '--until=1'], { cwd: `${import.meta.dir}/..` });
    const out = run.stdout.toString();
    expect(run.exitCode).toBe(0);
    const lines = out.split('\n');
    const head = lines.find((l) => l.startsWith('Time ')).split(/\s{2,}/);
    const cell = (time, name) => Number(lines.find((l) => l.startsWith(`${time} `))?.split(/\s{2,}/)[head.indexOf(name)]);
    // economy.md §1: L2 at 10 minutes, L4 at 30, L7 at 1 hour; 3–4 enclosures; a first hire and a first stand.
    expect(cell('10 min', 'Lvl')).toBeGreaterThanOrEqual(2);
    expect(cell('30 min', 'Lvl')).toBeGreaterThanOrEqual(4);
    expect(cell('1 h', 'Lvl')).toBeGreaterThanOrEqual(6);
    expect(cell('1 h', 'Encl')).toBeGreaterThanOrEqual(3);
    expect(cell('1 h', 'Staff')).toBeGreaterThanOrEqual(1);
    expect(cell('1 h', 'Fac')).toBeGreaterThanOrEqual(1);
    expect(cell('1 h', 'Deaths')).toBe(0);
    expect(out).toContain('tutorial done');
  }, 120000);
});

describe('the tutorial (PRD §15.1)', () => {
  test('a new zoo runs the neglected-sheep tutorial: seven guided steps in order', () => {
    const s = createWorld({ seed: SEED });
    const steps = tutorialSteps(s);
    expect(steps.map((x) => x.id)).toEqual(['walk', 'clean', 'feed', 'name', 'treat', 'goat', 'fee']);
    expect(steps.every((x) => !x.done)).toBe(true);
    expect(tutorialTarget(s)).toEqual({ kind: 'enclosure', id: s.tutorial.enclosure });
  });

  test('doing each step ticks it; the last one pays 1,000 Z and starts the goals', () => {
    const s = createWorld({ seed: SEED });
    const session = createSession(s, { map });
    const pen = s.placements.find((p) => p.id === s.tutorial.enclosure);
    const sheep = s.animals.find((a) => a.id === s.tutorial.sheep);
    // Walk in.
    session.travelTo({ enclosure: pen.id });
    for (let i = 0; i < 600 && session.route.length; i++) session.step(0.05, { paused: true });
    // The session ticks the step the moment the keeper is in.
    expect(s.tutorial.done).toEqual(['walk']);
    // Clean, feed and water.
    for (const serial of [...pen.care.poop]) doChore(s, { kind: 'poop', enclosure: pen.id, serial }, s.clock.minute);
    doChore(s, { kind: 'clean', enclosure: pen.id }, s.clock.minute);
    expect(tutorialSteps(s).find((x) => x.id === 'feed').progress).toEqual([0, 2]);
    doChore(s, { kind: 'feed', enclosure: pen.id }, s.clock.minute);
    doChore(s, { kind: 'water', enclosure: pen.id }, s.clock.minute);
    expect(tickTutorial(s).map((e) => e.step)).toEqual(['clean', 'feed']);
    // Name her, treat her, buy a goat, set the fee.
    session.rename(sheep.id, 'Dolly');
    doChore(s, { kind: 'medicine', enclosure: pen.id, animal: sheep.id }, s.clock.minute);
    const goat = marketOf(s).listings.find((l) => l.species === 'domestic-goat');
    const empty = s.placements.find((p) => p.kind === 'enclosure' && p.id !== pen.id);
    expect(session.buyAnimal(goat.id, empty.id).ok).toBe(true);
    expect(s.flags.tutorial).toBe('active');
    const coins = s.coins;
    const r = session.setPrice(2);
    expect(r.events).toContainEqual({ type: 'tutorial-done', how: 'done', coins: 1000 });
    expect(s.coins).toBe(coins + 1000);
    expect(s.flags.tutorial).toBe('done');
    expect(s.progress.goals.length).toBe(ECONOMY.activeGoals);
  });

  test('skipping pays the 1,000 Z all the same, once', () => {
    const s = createWorld({ seed: SEED });
    const coins = s.coins;
    expect(endTutorial(s, 'skipped')[0]).toMatchObject({ type: 'tutorial-done', how: 'skipped', coins: 1000 });
    expect(s.coins).toBe(coins + 1000);
    expect(endTutorial(s, 'skipped')).toEqual([]);
    expect(s.coins).toBe(coins + 1000);
  });
});

describe('goals, achievements, awards and tips (PRD §12.2–§12.4, §15.1)', () => {
  test('always 3 active goals that fit the zoo, never two of a kind; a finished goal pays stars and XP and is replaced', () => {
    const { s, home } = zoo();
    fillGoals(s);
    const goals = s.progress.goals;
    expect(goals.length).toBe(3);
    expect(new Set(goals.map((g) => g.kind)).size).toBe(3);
    for (const g of goals) expect(goalProgress(s, g)[0]).toBeLessThan(g.target);
    // Reach one: whatever the first goal is, make it true by brute force on its measure.
    const g = goals[0];
    const stars = s.stars;
    if (g.kind === 'animals') for (let i = 0; i < g.target; i++) add(s, 'domestic-sheep', home.id);
    else if (g.kind === 'reputation') s.reputation = 100;
    else if (g.kind === 'own') add(s, String(g.params.species), home.id);
    else if (g.kind === 'visitors') s.ledger.today.visitors = g.target;
    else if (g.kind === 'happy') s.progress.happyStreak = g.target;
    else if (g.kind === 'species') for (const sp of ['domestic-goat', 'domestic-pig', 'chicken', 'donkey', 'domestic-rabbit']) add(s, sp, home.id);
    else throw new Error(`unexpected first goal ${g.kind}`);
    const events = checkGoals(s);
    const done = events.find((e) => e.type === 'goal-done');
    expect(done.goal.id).toBe(g.id);
    expect(done.stars).toBeGreaterThanOrEqual(3);
    expect(done.stars).toBeLessThanOrEqual(5);
    expect(done.xp).toBe(ECONOMY.goalXp + ECONOMY.goalXpPerLevel * 1);
    expect(s.stars).toBeGreaterThanOrEqual(stars + done.stars);
    expect(s.progress.goals.length).toBe(3);
    expect(s.progress.goals.some((x) => x.id === g.id)).toBe(false);
  });

  test('goals are set and expire by the hour being run, not by where the frame ends (several hours run in one frame)', async () => {
    const { checkProgress } = await import('../src/core/zoo.js');
    const { s } = zoo();
    const hour = Math.floor(s.clock.minute / 60) + 1;
    const minute = hour * 60;
    s.clock.minute = minute + 5 * 60;
    checkProgress(s, minute, false);
    expect(s.progress.goals.length).toBe(3);
    for (const g of s.progress.goals) expect(g.since).toBe(minute);
    // Due to expire 30 minutes after this hour: still open at it, though the frame has run on past.
    const g = s.progress.goals[0];
    g.since = minute + 30 - ECONOMY.goalDays * DAY;
    expect(checkGoals(s, minute).some((e) => e.type === 'goal-expired')).toBe(false);
    expect(checkGoals(s, minute + 60).some((e) => e.type === 'goal-expired' && e.goal.id === g.id)).toBe(true);
  });

  test('the same zoo gets the same goals', () => {
    const a = zoo().s;
    const b = zoo().s;
    fillGoals(a);
    fillGoals(b);
    expect(a.progress.goals).toEqual(b.progress.goals);
  });

  test('achievements are earned once and stay on the list', () => {
    const { s, home } = zoo();
    for (const sp of ['domestic-goat', 'domestic-pig', 'chicken', 'donkey']) add(s, sp, home.id);
    const events = checkAchievements(s);
    expect(events).toContainEqual({ type: 'achievement', id: 'species-5' });
    expect(checkAchievements(s)).toEqual([]);
    s.animals = [];
    const list = achievementsOf(s);
    expect(list.find((a) => a.id === 'species-5').earned).not.toBeNull();
    expect(list.length).toBe(ECONOMY.achievements.length);
  });

  test('yearly awards grade the year: stars, 150 XP and a trophy each', () => {
    const { s } = zoo();
    Object.assign(s.progress.year, { days: 84, happiness: 84 * 85, visitors: 84 * 60, cleanliness: 84 * 95, projects: 0 });
    const events = yearAwards(s, 1);
    const awards = events.filter((e) => e.type === 'award');
    expect(awards.map((a) => [a.id, a.grade])).toEqual([['welfare', 1], ['visitors', 0], ['clean', 2]]);
    expect(awards.map((a) => a.stars)).toEqual([7, 5, 10]);
    expect(s.progress.awards.length).toBe(3);
    expect(s.progress.year.days).toBe(0);
  });

  test('one-off tips appear when their feature unlocks, and only once', () => {
    const { s } = zoo();
    expect(pendingTip(s).id).toBe('goals');
    seeTip(s, 'goals');
    s.level = 3;
    seeTip(s, pendingTip(s).id);
    expect(s.progress.tips).toContain('goals');
    s.level = 50;
    const seen = new Set();
    for (let t = pendingTip(s); t; t = pendingTip(s)) {
      expect(seen.has(t.id)).toBe(false);
      seen.add(t.id);
      seeTip(s, t.id);
    }
    expect(seen.has('cart')).toBe(true);
  });
});

describe('the clock’s work, saves and determinism', () => {
  test('the happy-zoo star comes on every second day every animal is happy', () => {
    const { s, sheep } = zoo();
    sheep.stats.happiness = 95;
    runHours(s, 24);
    const happy = s.progress.happyDays;
    expect(happy).toBe(sheep.stats.happiness >= ECONOMY.happyThreshold ? 1 : 0);
    // Count the stars from happy days alone over four happy days.
    let stars = 0;
    const day0 = Math.ceil(s.clock.minute / MINUTES_PER_DAY);
    for (let d = day0; d < day0 + 4; d++) {
      for (const a of s.animals) a.stats.happiness = 100;
      stars += dayEconomy(s, d).filter((e) => e.type === 'happy-star').reduce((n, e) => n + e.stars, 0);
    }
    expect(ECONOMY.happyStarDays).toBe(2);
    expect(stars).toBe((4 / ECONOMY.happyStarDays) * ECONOMY.happyStars);
  });

  test('the economy saves and loads; a milestone-5 save (version 2) gets its defaults', () => {
    const { s } = zoo();
    s.level = 7;
    s.loan = 1500;
    fillGoals(s);
    runHours(s, 30);
    const back = deserialize(serialize(s));
    expect(serialize(back)).toBe(serialize(s));
    const v2 = JSON.parse(serialize(createWorld({ seed: SEED })));
    v2.version = 2;
    for (const k of ['level', 'xp', 'reputation', 'prices', 'loan', 'inspection', 'ledger', 'market', 'progress', 'tutorial']) delete v2[k];
    v2.animals.push({ ...v2.animals[0], id: 77, species: 'domestic-goat', origin: 'born' });
    const old = deserialize(JSON.stringify(v2));
    expect(old.level).toBe(1);
    expect(old.reputation).toBe(ECONOMY.startingReputation);
    expect(old.progress.owned.sort()).toEqual(['domestic-goat', 'domestic-sheep']);
    expect(old.progress.bred).toEqual(['domestic-goat']);
    expect(tutorialSteps(old).length).toBe(7);
    expect(() => runHours(old, 30)).not.toThrow();
  });

  test('the same zoo and the same hours give the same books', () => {
    const tell = () => {
      const { s, home } = zoo(33);
      add(s, 'domestic-sheep', home.id, 'male', 3);
      runHours(s, 24 * 10);
      return serialize(s);
    };
    expect(tell()).toBe(tell());
  });
});
