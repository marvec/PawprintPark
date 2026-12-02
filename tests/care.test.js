// Animals and care (PRD §5, §6): needs and soft scoring, the four stats, feeding and water from the storehouse,
// illness and the vet, breeding and the life cycle, death, personality and interaction, chores and alerts. Every
// test runs the real simulation on a seeded zoo, so it is deterministic.

import { describe, expect, test } from 'bun:test';
import { forceWeather } from '../src/core/weather.js';
import { alertsOf, warningsOf } from '../src/core/alerts.js';
import { ageYears, compatibility, compatibilityLists, createAnimal, familyOf, lifeStage, related, rollTraits } from '../src/core/animals.js';
import { activityOf, asleepAt } from '../src/core/behaviour.js';
import { birthIfDue, canBreed, gestationDays, relativesNearby, tryMating } from '../src/core/breeding.js';
import { dailyNeed, die, feederStatus, freshness, tickDay, tickHour } from '../src/core/care.js';
import { careBy, CHORES, choresNear, doChore, equipmentAt } from '../src/core/chores.js';
import { equipmentLayout, frameOf, gateTile, poopSpot, wearOf } from '../src/core/enclosure.js';
import { callVet, canMedicate, fallIll, fatal, medicate, vetCost, vetVisit, worsenHourly } from '../src/core/illness.js';
import { drivers, feltTemperature, happinessTarget } from '../src/core/needs.js';
import { createRng } from '../src/core/rng.js';
import { addEquipment, buyFood, buyMedicine, checkEquipment, upgradeCost, upgradeEnclosure } from '../src/core/shop.js';
import { createWorld, deserialize, SAVE_VERSION, serialize } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, temperatureAt } from '../src/core/time.js';
import { CARE, ILLNESS_IDS, ILLNESSES, MEDICINES, NEEDS, TRAITS } from '../src/data/animals.js';
import { ECONOMY } from '../src/data/economy.js';
import { SPECIES } from '../src/data/species.js';

const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const HOUR = 60;

/** A zoo past its tutorial, with the sheep healthy and its enclosure clean, fed and watered. */
function zoo(seed = 11) {
  const s = createWorld({ seed });
  s.flags.tutorial = 'done';
  const sheep = s.animals[0];
  sheep.illness = null;
  Object.assign(sheep.stats, { happiness: 80, health: 100, food: 90, water: 90 });
  const home = s.placements.find((p) => p.id === sheep.enclosure);
  Object.assign(home.care, { cleanliness: 100, poop: [], water: 100, waterQuality: 100, fence: 100 });
  s.store.food.hay = 500;
  // Everything unlocked and a big storehouse: these tests are about care, not progression (economy.test.js).
  s.level = 50;
  s.store.level = 20;
  s.coins = 100000;
  return { s, sheep, home, empty: s.placements.find((p) => p.kind === 'enclosure' && p.id !== sheep.enclosure) };
}

const hourOf = (s) => Math.floor(s.clock.minute / HOUR);
/** Runs the simulation for `hours`, moving the clock along; returns every event. */
function run(s, hours) {
  const events = [];
  for (let i = 0; i < hours; i++) {
    const h = hourOf(s) + 1;
    s.clock.minute = h * HOUR;
    events.push(...tickHour(s, h));
    if (h % 24 === 0) events.push(...tickDay(s, h / 24));
  }
  return events;
}
const add = (s, species, enclosure, sex = 'female', years = 5, extra = {}) =>
  Object.assign(createAnimal(s, { species, sex, enclosure, bornMinute: s.clock.minute - years * YEAR }), extra);
/** A good keeper's day: feeders filled to the need, fresh water, a clean enclosure. */
function tend(s, p) {
  doChore(s, { kind: 'feed', enclosure: p.id }, s.clock.minute);
  doChore(s, { kind: 'water', enclosure: p.id }, s.clock.minute);
  p.care.poop = [];
  doChore(s, { kind: 'clean', enclosure: p.id }, s.clock.minute);
}
/** Runs whole days, tending the enclosure each morning; returns every event. */
function days(s, p, n) {
  const events = [];
  for (let d = 0; d < n; d++) {
    tend(s, p);
    events.push(...run(s, 24));
  }
  return events;
}
const driver = (s, a, id) => drivers(s, a, s.clock.minute).find((d) => d.id === id);

describe('species data (PRD §6.1)', () => {
  test('every v1 species has its biome, space, group, temperature range, water, diet and enrichment', () => {
    for (const sp of SPECIES.filter((x) => x.v1)) {
      const n = NEEDS[sp.id];
      expect(n).toBeDefined();
      expect(n.space).toBeGreaterThan(0);
      expect(n.group[0]).toBeLessThanOrEqual(n.group[1]);
      expect(n.temp[0]).toBeLessThan(n.temp[1]);
      expect(['drink', 'swim']).toContain(n.water);
      expect(ECONOMY.foodPrices[n.food]).toBeGreaterThan(0);
      expect(n.enrichment.length).toBeGreaterThan(0);
      expect(n.maturity).toBeLessThan(n.lifespan);
      expect(n.litter[0]).toBeGreaterThanOrEqual(1);
    }
  });

  test('biology is scaled to the calendar: a lion carries for about 3.5 months, an elephant for 22', () => {
    expect(gestationDays('lion') / 7).toBeCloseTo(3.6, 0);
    expect(gestationDays('asian-elephant') / 7).toBeCloseTo(21.2, 0);
  });
});

describe('needs and soft scoring (PRD §6.1, §6.2)', () => {
  test('space: too many animals for the ground says how many tiles are missing, for everyone there', () => {
    const { s, sheep, home } = zoo();
    expect(driver(s, sheep, 'space').score).toBe(100);
    for (let i = 0; i < 5; i++) add(s, 'domestic-sheep', home.id);
    const d = driver(s, sheep, 'space');
    expect(d.score).toBeLessThan(100);
    expect(d.note).toBe('driver.space.short');
    expect(d.params.tiles).toBe(6 * NEEDS['domestic-sheep'].space - 36);
    // Overcrowding lowers everyone's happiness (PRD §6.6).
    for (const a of s.animals) expect(driver(s, a, 'space').score).toBe(d.score);
  });

  test('biome: the wrong habitat scores low but never stops the animal living there', () => {
    const { s, empty } = zoo();
    const lion = add(s, 'lion', empty.id);
    expect(driver(s, lion, 'biome')).toMatchObject({ score: 35, note: 'driver.biome.wrong', params: { biome: 'african-savanna' } });
    expect(happinessTarget(s, lion, s.clock.minute)).toBeGreaterThan(0);
  });

  test('group: too few or too many of its own kind', () => {
    const { s, sheep, home } = zoo();
    expect(driver(s, sheep, 'social')).toMatchObject({ note: 'driver.social.few', params: { count: 2 } });
    add(s, 'domestic-sheep', home.id);
    expect(driver(s, sheep, 'social').score).toBe(100);
    for (let i = 0; i < 10; i++) add(s, 'domestic-sheep', home.id);
    expect(driver(s, sheep, 'social').note).toBe('driver.social.many');
  });

  test('enrichment: names the missing item; buying it and upgrading the habitat help', () => {
    const { s, sheep, home } = zoo();
    const before = driver(s, sheep, 'enrichment');
    expect(before).toMatchObject({ note: 'driver.enrichment.missing', params: { item: 'shelter' } });
    addEquipment(s, home, 'shelter');
    const mid = driver(s, sheep, 'enrichment');
    expect(mid.score).toBeGreaterThan(before.score);
    upgradeEnclosure(s, home);
    expect(driver(s, sheep, 'enrichment').score).toBeGreaterThan(mid.score);
  });

  test('cleanliness: the driver follows the enclosure', () => {
    const { s, sheep, home } = zoo();
    home.care.cleanliness = 30;
    expect(driver(s, sheep, 'cleanliness')).toMatchObject({ score: 30, note: 'driver.cleanliness.dirty' });
  });

  test('temperature: outside the comfort range scores low; heaters, coolers and the Reptile House help', () => {
    const { s, empty } = zoo();
    // January: about 1 °C outside, far too cold for an iguana outdoors.
    s.clock.minute = 10 * 1440 + 12 * 60;
    forceWeather(s, 'sun');
    const iguana = add(s, 'green-iguana', empty.id);
    const cold = feltTemperature(s, empty, 'green-iguana', s.clock.minute);
    expect(cold.off).toBeLessThan(-10);
    expect(driver(s, iguana, 'temperature').note).toBe('driver.temperature.cold');
    addEquipment(s, empty, 'heater');
    expect(feltTemperature(s, empty, 'green-iguana', s.clock.minute).off).toBeGreaterThan(cold.off);
    expect(feltTemperature(s, { ...empty, biome: 'reptile-house' }, 'green-iguana', s.clock.minute)).toMatchObject({ felt: 28, off: 0 });
    // July: a penguin in the polar biome is too warm until a cooler goes in.
    s.clock.minute = 6 * 7 * 1440 + 15 * 60;
    forceWeather(s, 'sun');
    const polar = { ...empty, biome: 'polar', equipment: ['feeder', 'water'] };
    const hot = feltTemperature(s, polar, 'gentoo-penguin', s.clock.minute);
    expect(hot.off).toBeGreaterThan(0);
    expect(feltTemperature(s, { ...polar, equipment: ['feeder', 'water', 'cooler', 'shelter'] }, 'gentoo-penguin', s.clock.minute).off).toBeLessThan(hot.off);
  });

  test('the outdoor temperature follows the months and the hour', () => {
    const jan = temperatureAt(10 * 1440 + 15 * 60);
    const jul = temperatureAt(45 * 1440 + 15 * 60);
    expect(jul - jan).toBeGreaterThan(15);
    expect(temperatureAt(45 * 1440 + 15 * 60)).toBeGreaterThan(temperatureAt(45 * 1440 + 3 * 60));
  });

  test('water: swimmers need a pool, from a water biome or the pool equipment, and want it clean', () => {
    const { s, empty } = zoo();
    const otter = add(s, 'asian-small-clawed-otter', empty.id);
    expect(driver(s, otter, 'water')).toMatchObject({ score: 20, note: 'driver.water.pool' });
    addEquipment(s, empty, 'pool');
    expect(driver(s, otter, 'water').score).toBe(100);
    empty.care.waterQuality = 20;
    expect(driver(s, otter, 'water').note).toBe('driver.water.dirty');
    const { sheep } = zoo();
    expect(drivers(s, sheep, s.clock.minute).some((d) => d.id === 'water')).toBe(false);
  });

  test('visitors, personality and recent petting each have their driver', () => {
    const { s, sheep } = zoo();
    sheep.traits = ['shy', 'grumpy'];
    // Calm with nobody in the park; a shy animal minds people whenever they're about (PRD §6.2).
    expect(driver(s, sheep, 'visitors')).toEqual({ id: 'visitors', score: CARE.visitorsCalm });
    s.crowd.inPark = 5;
    expect(driver(s, sheep, 'visitors').note).toBe('driver.visitors.shy');
    expect(driver(s, sheep, 'personality').score).toBe(65);
    expect(driver(s, sheep, 'treat').score).toBe(60);
    sheep.care.pet = s.clock.minute;
    expect(driver(s, sheep, 'treat')).toMatchObject({ score: 100, note: 'driver.treat.recent' });
  });

  test('happiness moves toward its target a few points an hour; hunger and thirst pull it down', () => {
    const { s, sheep } = zoo();
    sheep.stats.happiness = 10;
    const target = happinessTarget(s, sheep, s.clock.minute);
    run(s, 1);
    expect(sheep.stats.happiness).toBeCloseTo(10 + CARE.happinessStep, 5);
    expect(target).toBeGreaterThan(40);
    const fed = happinessTarget(s, sheep, s.clock.minute);
    sheep.stats.food = 0;
    sheep.stats.water = 0;
    expect(happinessTarget(s, sheep, s.clock.minute)).toBeLessThan(fed - 40);
  });
});

describe('the four stats, feeding and water (PRD §6.2, §6.4)', () => {
  test('hunger and thirst drain by the hour; a greedy animal gets hungry faster', () => {
    const { s, sheep, home } = zoo();
    const greedy = add(s, 'domestic-sheep', home.id, 'female', 3, { traits: ['greedy'] });
    sheep.traits = ['shy'];
    for (const a of [sheep, greedy]) Object.assign(a.stats, { food: 100, water: 100 });
    run(s, 3);
    expect(sheep.stats.food).toBeCloseTo(100 - 3 * CARE.hungerPerHour, 5);
    expect(sheep.stats.water).toBeCloseTo(100 - 3 * CARE.thirstPerHour, 5);
    expect(greedy.stats.food).toBeLessThan(sheep.stats.food);
  });

  test('animals eat their portions from the feeder; the feeder shows portions against today\'s need (3/4)', () => {
    const { s, sheep, home } = zoo();
    add(s, 'domestic-sheep', home.id);
    expect(dailyNeed(s, home)).toEqual({ hay: 4 });
    home.care.feeder = { hay: 3 };
    home.care.fedAt = s.clock.minute;
    expect(feederStatus(s, home)).toEqual([{ food: 'hay', have: 3, need: 4 }]);
    sheep.stats.food = 20;
    run(s, 1);
    expect(home.care.feeder.hay).toBe(2);
    expect(sheep.lastAte).toBe(s.clock.minute);
    expect(sheep.stats.food).toBeGreaterThan(60);
  });

  test('food goes stale after a day and rots after two; rotten food gives food poisoning', () => {
    const { s, home } = zoo();
    home.care.feeder = { hay: 2 };
    home.care.fedAt = s.clock.minute;
    expect(freshness(home.care, s.clock.minute)).toBe('fresh');
    expect(freshness(home.care, s.clock.minute + 30 * HOUR)).toBe('stale');
    expect(freshness(home.care, s.clock.minute + 49 * HOUR)).toBe('rotten');
    // Across many hungry sheep and rotten feeders, some get food poisoning.
    let poisoned = 0;
    for (let seed = 1; seed < 40; seed++) {
      const z = zoo(seed);
      z.home.care.feeder = { hay: 4 };
      z.home.care.fedAt = z.s.clock.minute - 60 * HOUR;
      z.sheep.stats.food = 10;
      run(z.s, 1);
      if (z.sheep.illness?.id === 'food-poisoning') poisoned++;
    }
    expect(poisoned).toBeGreaterThan(3);
    expect(poisoned).toBeLessThan(30);
  });

  test('filling the feeder takes food from the storehouse and throws out rotten food; no stock, no feeding', () => {
    const { s, home } = zoo();
    s.store.food.hay = 10;
    home.care.feeder = { hay: 1 };
    home.care.fedAt = s.clock.minute - 50 * HOUR;
    const r = doChore(s, { kind: 'feed', enclosure: home.id }, s.clock.minute);
    expect(r.ok).toBe(true);
    expect(home.care.feeder.hay).toBe(2);
    expect(s.store.food.hay).toBe(8);
    expect(home.care.fedAt).toBe(s.clock.minute);
    s.store.food.hay = 0;
    home.care.feeder = {};
    expect(doChore(s, { kind: 'feed', enclosure: home.id }, s.clock.minute)).toMatchObject({ ok: false, reason: 'no-food' });
  });

  test('eating well above the need for several days brings overfeeding', () => {
    let overfed = 0;
    for (let seed = 1; seed < 15; seed++) {
      const { s, sheep, home } = zoo(seed);
      s.store.food.hay = 10000;
      for (let d = 0; d < 8; d++) {
        // Filling the feeder to the brim every day tempts the sheep to keep snacking.
        for (let k = 0; k < 3; k++) doChore(s, { kind: 'feed', enclosure: home.id }, s.clock.minute);
        doChore(s, { kind: 'water', enclosure: home.id }, s.clock.minute);
        run(s, 24);
      }
      if (sheep.illness?.id === 'overfeeding' || sheep.history.some((h) => h.illness === 'overfeeding')) overfed++;
    }
    expect(overfed).toBeGreaterThan(5);
  });

  test('water points drain and get dirty; dirty water makes animals ill', () => {
    const { s, sheep, home } = zoo();
    sheep.stats.water = 10;
    run(s, 1);
    expect(home.care.water).toBe(100 - CARE.troughPerDrink);
    expect(home.care.waterQuality).toBeLessThan(100);
    let sick = 0;
    for (let seed = 1; seed < 60; seed++) {
      const z = zoo(seed);
      z.home.care.waterQuality = 0;
      for (let h = 0; h < 6; h++) {
        z.sheep.stats.water = 10;
        run(z.s, 1);
      }
      if (z.sheep.illness?.id === 'stomach-bug') sick++;
    }
    expect(sick).toBeGreaterThan(5);
  });

  test('health falls with illness and comes back when well and fed', () => {
    const { s, sheep } = zoo();
    sheep.stats.health = 50;
    run(s, 4);
    expect(sheep.stats.health).toBeCloseTo(50 + 4 * CARE.healPerHour, 5);
    fallIll(sheep, 'parasites', s.clock.minute);
    const h = sheep.stats.health;
    run(s, 1);
    expect(sheep.stats.health).toBeLessThan(h);
  });
});

describe('enclosures: equipment, upgrades, poop, cleanliness, fences (PRD §5)', () => {
  test('every enclosure has a feeder and a water point; more equipment fits up to its slots', () => {
    const { s, home } = zoo();
    expect(home.equipment).toEqual(['feeder', 'water']);
    expect(addEquipment(s, home, 'feeder').ok).toBe(true);
    expect(addEquipment(s, home, 'toy').ok).toBe(true);
    expect(checkEquipment(s, home, 'chute')).toMatchObject({ ok: false, reason: 'full' });
    // Two feeders stand in different places.
    const feeders = equipmentLayout(home).filter((e) => e.id === 'feeder');
    expect(feeders.length).toBe(2);
    expect(feeders[0].lx === feeders[1].lx && feeders[0].lz === feeders[1].lz).toBe(false);
    s.coins = 0;
    const big = { ...home, size: 'XL', equipment: ['feeder', 'water'] };
    expect(checkEquipment(s, big, 'shelter')).toMatchObject({ ok: false, reason: 'coins' });
    expect(checkEquipment(s, { ...big, biome: 'coast' }, 'pool').reason).toBe('has-pool');
    expect(checkEquipment(s, { ...big, biome: 'reptile-house' }, 'heater').reason).toBe('house');
  });

  test('habitat upgrades: three levels at 1×, 2× and 4× the enclosure price', () => {
    const { s, home } = zoo();
    const price = ECONOMY.enclosureCoins.S;
    expect(upgradeCost(s, home)).toBe(price);
    for (const k of [1, 2, 4]) {
      const coins = s.coins;
      expect(upgradeEnclosure(s, home)).toMatchObject({ ok: true, cost: price * k });
      expect(coins - s.coins).toBe(price * k);
    }
    expect(home.upgrade).toBe(3);
    expect(upgradeEnclosure(s, home)).toMatchObject({ ok: false, reason: 'max' });
  });

  test('animals leave poop piles; each one is picked up on its own; dirt lowers cleanliness', () => {
    const { s, home } = zoo();
    run(s, 48);
    expect(home.care.poop.length).toBeGreaterThan(1);
    expect(home.care.cleanliness).toBeLessThan(100);
    const before = home.care.poop.length;
    const serial = home.care.poop[0];
    const f = frameOf(home);
    const spot = poopSpot(home, serial);
    const [x, z] = f.toMap(spot.lx, spot.lz);
    const chores = choresNear(s, { x, z }, s.clock.minute);
    const pick = chores.find((c) => c.kind === 'poop');
    expect(pick).toBeDefined();
    doChore(s, pick, s.clock.minute);
    expect(home.care.poop.length).toBe(before - 1);
    doChore(s, { kind: 'clean', enclosure: home.id }, s.clock.minute);
    expect(home.care.cleanliness).toBe(100);
  });

  test('low cleanliness raises the risk of parasites and infections', () => {
    let ill = 0;
    for (let seed = 1; seed < 40; seed++) {
      const z = zoo(seed);
      z.home.care.cleanliness = 0;
      z.home.care.poop = Array.from({ length: 20 }, (_, i) => i + 1);
      run(z.s, 48);
      if (['parasites', 'infection'].includes(z.sheep.illness?.id)) ill++;
    }
    expect(ill).toBeGreaterThan(3);
    // A clean enclosure: none.
    let clean = 0;
    for (let seed = 1; seed < 40; seed++) {
      const z = zoo(seed);
      run(z.s, 48);
      if (['parasites', 'infection'].includes(z.sheep.illness?.id)) clean++;
    }
    expect(clean).toBeLessThan(ill);
  });

  test('fences wear down, look worn, can break, and a repair makes them new', () => {
    const { s, home } = zoo();
    expect(wearOf(home.care)).toBe('new');
    let broke = null;
    for (let d = 0; d < 200 && !broke; d++) broke = run(s, 24).find((e) => e.type === 'fence-broke');
    expect(broke).toBeDefined();
    expect(wearOf(home.care)).toBe('broken');
    const chore = choresNear(s, { x: gateTile(home).x + 0.5, z: gateTile(home).z + 0.5 }, s.clock.minute).find((c) => c.kind === 'repair');
    expect(chore).toBeDefined();
    doChore(s, chore, s.clock.minute);
    expect(home.care).toMatchObject({ fence: 100, broken: false });
  });
});

describe('illness and the vet (PRD §6.5)', () => {
  test('there are 12 illnesses; mild ones have an over-the-counter medicine', () => {
    expect(ILLNESS_IDS.length).toBe(12);
    for (const id of ILLNESS_IDS) expect(MEDICINES).toContain(ILLNESSES[id].medicine);
  });

  test('mild: the keeper gives medicine from the storehouse; serious: medicine is refused and the vet is needed', () => {
    for (const id of ILLNESS_IDS) {
      const { s, sheep } = zoo();
      s.store.medicine = {};
      fallIll(sheep, id, s.clock.minute);
      expect(canMedicate(s, sheep)).toMatchObject({ ok: false, reason: 'no-medicine' });
      buyMedicine(s, ILLNESSES[id].medicine, 1);
      expect(medicate(s, sheep, s.clock.minute).ok).toBe(true);
      expect(sheep.illness).toBe(null);
      expect(sheep.history.at(-1)).toMatchObject({ illness: id, severity: 'mild', outcome: 'treated' });
    }
    const { s, sheep } = zoo();
    fallIll(sheep, 'parasites', s.clock.minute, 'serious');
    s.store.medicine.parasites = 5;
    expect(canMedicate(s, sheep)).toMatchObject({ ok: false, reason: 'vet' });
  });

  test('untreated illness gets worse, and critical for too long is fatal', () => {
    const { s, sheep } = zoo();
    fallIll(sheep, 'food-poisoning', s.clock.minute);
    const rng = createRng(3);
    let worse = 0;
    for (let h = 0; h < 24 * 20 && sheep.illness.severity !== 'critical'; h++) if (worsenHourly(sheep, rng, s.clock.minute + h * HOUR)) worse++;
    expect(worse).toBe(2);
    expect(fatal(sheep.illness, sheep.illness.stageSince + CARE.criticalDays * MINUTES_PER_DAY - 1)).toBe(false);
    expect(fatal(sheep.illness, sheep.illness.stageSince + CARE.criticalDays * MINUTES_PER_DAY)).toBe(true);
    // In the simulation, the animal dies of it.
    sheep.illness.stageSince = s.clock.minute - CARE.criticalDays * MINUTES_PER_DAY;
    const died = run(s, 1).find((e) => e.type === 'died');
    expect(died).toMatchObject({ cause: 'illness', preventable: true });
    expect(s.remembered.at(-1)).toMatchObject({ id: sheep.id, cause: 'illness' });
  });

  test('the vet call-out costs coins, arrives later, needs several visits for serious cases and books the next check', () => {
    const { s, sheep } = zoo();
    fallIll(sheep, 'parasites', s.clock.minute, 'serious');
    const coins = s.coins;
    const call = callVet(s, sheep, s.clock.minute);
    expect(call).toMatchObject({ ok: true, cost: vetCost('domestic-sheep') });
    expect(vetCost('domestic-sheep')).toBe(ECONOMY.vetBase + ECONOMY.vetPerTier * 1);
    expect(coins - s.coins).toBe(call.cost);
    expect(callVet(s, sheep, s.clock.minute)).toMatchObject({ ok: false, reason: 'called' });
    const events = run(s, ECONOMY.vetDelayHours);
    expect(events.find((e) => e.type === 'vet')).toMatchObject({ cured: false });
    expect(sheep.illness.nextCheck).toBe(s.clock.minute + MINUTES_PER_DAY);
    // While the vet has it in hand it doesn't get worse.
    const rng = createRng(1);
    for (let h = 0; h < 20; h++) expect(worsenHourly(sheep, rng, s.clock.minute + h * HOUR)).toBe(null);
    expect(vetVisit(sheep, s.clock.minute + MINUTES_PER_DAY)).toMatchObject({ cured: true });
    expect(sheep.history.at(-1).outcome).toBe('vet');
    // A critical case becomes serious at the first visit and needs one more.
    fallIll(sheep, 'injury', s.clock.minute, 'critical');
    vetVisit(sheep, s.clock.minute);
    expect(sheep.illness).toMatchObject({ severity: 'serious', visits: 1, needed: ILLNESSES.injury.visits + 1 });
    s.coins = 0;
    expect(callVet(s, sheep, s.clock.minute)).toMatchObject({ ok: false, reason: 'coins' });
  });

  test('heat and cold, old age, fights and plain bad luck cause illnesses too', () => {
    // Extreme cold: an iguana outdoors in January.
    let frost = 0;
    for (let seed = 1; seed < 30; seed++) {
      const { s, empty } = zoo(seed);
      s.clock.minute = 10 * 1440;
      const ig = add(s, 'green-iguana', empty.id);
      run(s, 48);
      if (ig.illness?.id === 'frostbite' || ig.illness?.id === 'cold' || s.remembered.length) frost++;
    }
    expect(frost).toBeGreaterThan(5);
    // Old age.
    let old = 0;
    for (let seed = 1; seed < 30; seed++) {
      const { s, sheep } = zoo(seed);
      sheep.bornMinute = s.clock.minute - 11 * YEAR;
      expect(lifeStage(sheep, s.clock.minute)).toBe('elderly');
      run(s, 24 * 20);
      if (['arthritis', 'dental'].includes(sheep.illness?.id) || sheep.history.some((h) => ['arthritis', 'dental'].includes(h.illness))) old++;
    }
    expect(old).toBeGreaterThan(3);
  });
});

describe('fights and death (PRD §6.7)', () => {
  test('species that must never share fight; the weaker is hurt, and dies if already weak', () => {
    expect(compatibility('lion', 'plains-zebra')).toBe('never');
    expect(compatibility('plains-zebra', 'reticulated-giraffe')).toBe('good');
    expect(compatibility('plains-zebra', 'domestic-goat')).toBe('neutral');
    expect(compatibilityLists('lion').never).toContain('meerkat');
    const { s, empty } = zoo();
    const lion = add(s, 'lion', empty.id);
    const zebra = add(s, 'plains-zebra', empty.id);
    let fight = null;
    for (let h = 0; h < 500 && !fight; h++) fight = run(s, 1).find((e) => e.type === 'fight');
    expect(fight).toMatchObject({ animal: zebra.id, with: lion.id });
    expect(zebra.illness?.id === 'injury' || s.remembered.some((r) => r.id === zebra.id)).toBe(true);
    const z2 = add(s, 'plains-zebra', empty.id);
    z2.stats.health = 10;
    let died = null;
    for (let h = 0; h < 2000 && !died; h++) died = run(s, 1).find((e) => e.type === 'died' && e.cause === 'fight');
    expect(died).toBeDefined();
    expect(lion.stats.health).toBeGreaterThan(0);
  });

  test('old age ends a life past its span; that death is not preventable', () => {
    const { s, sheep } = zoo();
    sheep.bornMinute = s.clock.minute - NEEDS['domestic-sheep'].lifespan * YEAR;
    let died = null;
    for (let d = 0; d < 100 && !died; d++) died = run(s, 24).find((e) => e.type === 'died');
    expect(died).toMatchObject({ cause: 'old-age', preventable: false });
    expect(s.remembered[0]).toMatchObject({ species: 'domestic-sheep', cause: 'old-age' });
    expect(s.animals.length).toBe(0);
  });

  test('neglect kills, but never during the tutorial', () => {
    const t = createWorld({ seed: 4 });
    run(t, 24 * 12);
    expect(t.animals.length).toBe(1);
    expect(t.animals[0].illness.severity).toBe('mild');
    const s = createWorld({ seed: 4 });
    s.flags.tutorial = 'done';
    const events = run(s, 24 * 12);
    expect(events.find((e) => e.type === 'died')).toBeDefined();
    expect(s.animals.length).toBe(0);
  });

  test('a death adds the animal to the Remembered list and cancels its vet call', () => {
    const { s, sheep } = zoo();
    fallIll(sheep, 'cold', s.clock.minute, 'serious');
    callVet(s, sheep, s.clock.minute);
    const e = die(s, sheep, 'illness', s.clock.minute);
    expect(e).toMatchObject({ type: 'died', cause: 'illness', preventable: true });
    expect(s.vetCalls).toEqual([]);
    expect(s.remembered.map((r) => r.id)).toEqual([sheep.id]);
  });
});

describe('breeding and the life cycle (PRD §6.6)', () => {
  function pair(seed = 21) {
    const z = zoo(seed);
    const ram = add(z.s, 'domestic-sheep', z.home.id, 'male', 3);
    for (const a of [z.sheep, ram]) a.stats.happiness = 90;
    return { ...z, ram };
  }

  test('life stages follow maturity and lifespan', () => {
    const { s, home } = zoo();
    const lamb = add(s, 'domestic-sheep', home.id, 'female', 0.1);
    expect(lifeStage(lamb, s.clock.minute)).toBe('baby');
    lamb.bornMinute = s.clock.minute - 0.6 * YEAR;
    expect(lifeStage(lamb, s.clock.minute)).toBe('juvenile');
    lamb.bornMinute = s.clock.minute - 2 * YEAR;
    expect(lifeStage(lamb, s.clock.minute)).toBe('adult');
    expect(ageYears(lamb, s.clock.minute)).toBeCloseTo(2, 5);
  });

  test('mating needs an adult male and female, happy, allowed, in the same enclosure', () => {
    const { s, sheep, ram, empty } = pair();
    const m = s.clock.minute;
    expect(canBreed(sheep, m) && canBreed(ram, m)).toBe(true);
    sheep.breeding = false;
    expect(canBreed(sheep, m)).toBe(false);
    sheep.breeding = true;
    sheep.stats.happiness = CARE.breedHappiness - 1;
    expect(canBreed(sheep, m)).toBe(false);
    sheep.stats.happiness = 90;
    ram.enclosure = empty.id;
    expect(tryMating(s, sheep, { next: () => 0, pick: (l) => l[0], int: (a) => a }, m)).toBe(null);
    ram.enclosure = sheep.enclosure;
    const young = add(s, 'domestic-sheep', sheep.enclosure, 'male', 0.5, { stats: { happiness: 90, health: 100, food: 90, water: 90 } });
    expect(canBreed(young, m)).toBe(false);
  });

  test('a pregnancy lasts the species\' gestation; the litter is born with parents, names and baby looks', () => {
    const { s, sheep, ram } = pair();
    let mated = null;
    for (let d = 0; d < 60 && !mated; d++) mated = days(s, s.placements.find((p) => p.id === sheep.enclosure), 1).find((e) => e.type === 'mated');
    expect(mated).toMatchObject({ animal: sheep.id, mate: ram.id });
    // Mating happens at the start of a day; the birth is due one gestation later.
    expect((sheep.pregnancy.due - Math.round(gestationDays('domestic-sheep') * MINUTES_PER_DAY)) % MINUTES_PER_DAY).toBe(0);
    expect(sheep.pregnancy.litter).toBeGreaterThanOrEqual(1);
    expect(sheep.pregnancy.litter).toBeLessThanOrEqual(2);
    const litter = sheep.pregnancy.litter;
    s.clock.minute = sheep.pregnancy.due;
    const born = birthIfDue(s, sheep, createRng(1), s.clock.minute);
    expect(born.babies.length).toBe(litter);
    for (const id of born.babies) {
      const b = s.animals.find((a) => a.id === id);
      expect(b.parents).toEqual([sheep.id, ram.id]);
      expect(b.name).toBeTruthy();
      expect(lifeStage(b, s.clock.minute)).toBe('baby');
      expect(familyOf(s, b).mother.id).toBe(sheep.id);
    }
    expect(sheep.pregnancy).toBe(null);
    expect(canBreed(sheep, s.clock.minute)).toBe(false);
    expect(familyOf(s, sheep).children.length).toBe(litter);
  });

  test('breeding close relatives harms the babies\' health, and the UI can warn about it', () => {
    const { s, sheep, ram } = pair();
    const son = add(s, 'domestic-sheep', sheep.enclosure, 'male', 2, { parents: [sheep.id, ram.id], origin: 'born' });
    expect(related(sheep, son)).toBe(true);
    expect(relativesNearby(s, sheep).map((a) => a.id)).toEqual([son.id]);
    ram.enclosure = -1;
    sheep.pregnancy = { father: son.id, due: s.clock.minute, litter: 1 };
    const born = birthIfDue(s, sheep, createRng(2), s.clock.minute);
    expect(born.inbred).toBe(true);
    const baby = s.animals.find((a) => a.id === born.babies[0]);
    expect(baby.stats.health).toBe(100 - CARE.inbredHealth);
    // Bought animals have no parents in the zoo: a new bloodline.
    expect(related(sheep, add(s, 'domestic-sheep', sheep.enclosure, 'male'))).toBe(false);
  });
});

describe('personality and interaction (PRD §6.8)', () => {
  test('one or two traits, never contradicting each other', () => {
    for (let seed = 0; seed < 200; seed++) {
      const t = rollTraits(createRng(seed));
      expect(t.length === 1 || t.length === 2).toBe(true);
      for (const x of t) expect(TRAITS).toContain(x);
      expect(t.includes('shy') && t.includes('social')).toBe(false);
      expect(t.includes('lazy') && t.includes('playful')).toBe(false);
    }
  });

  test('tame animals are petted and brushed; wild ones take treats; dangerous ones only through a chute', () => {
    expect(careBy(NEEDS['domestic-sheep'], 'pet', true, false)).toBe('hand');
    expect(careBy(NEEDS['plains-zebra'], 'pet', true, false)).toBe(null);
    expect(careBy(NEEDS['plains-zebra'], 'treat', true, false)).toBe('hand');
    expect(careBy(NEEDS.lion, 'treat', true, false)).toBe(null);
    expect(careBy(NEEDS.lion, 'treat', false, true)).toBe('chute');
  });

  test('petting gives a boost and hearts, then a cooldown', () => {
    const { s, sheep, home } = zoo();
    sheep.stats.happiness = 50;
    const keeper = { x: gateTile(home).x + 0.5, z: gateTile(home).z + 0.5 - (home.rot === 0 ? 1 : 0) };
    const inside = { x: frameOf(home).cx, z: frameOf(home).cz };
    const pet = choresNear(s, inside, s.clock.minute).find((c) => c.kind === 'pet');
    expect(pet.ok).toBe(true);
    expect(doChore(s, pet, s.clock.minute)).toMatchObject({ ok: true, event: { type: 'hearts' } });
    expect(sheep.stats.happiness).toBe(50 + CARE.careBoost.pet);
    expect(choresNear(s, inside, s.clock.minute).find((c) => c.kind === 'pet')).toMatchObject({ ok: false, reason: 'cooldown' });
    expect(choresNear(s, inside, s.clock.minute + CARE.careCooldownHours * HOUR).find((c) => c.kind === 'pet').ok).toBe(true);
    expect(keeper).toBeDefined();
  });
});

describe('chores and the keeper (PRD §4)', () => {
  test('every chore takes one to two seconds', () => {
    for (const c of Object.values(CHORES)) {
      expect(c.seconds).toBeGreaterThanOrEqual(1);
      expect(c.seconds).toBeLessThanOrEqual(2);
    }
  });

  test('the feeder and the water point are filled from beside them, inside the enclosure', () => {
    const { s, home } = zoo();
    home.care.water = 10;
    const [feeder] = equipmentAt(s, home, 'feeder');
    const near = choresNear(s, { x: feeder.x + 0.5, z: feeder.z }, s.clock.minute);
    expect(near[0]).toMatchObject({ kind: 'feed', ok: true });
    expect(near.some((c) => c.kind === 'water')).toBe(false);
    const [water] = equipmentAt(s, home, 'water');
    expect(choresNear(s, { x: water.x - 0.5, z: water.z }, s.clock.minute).some((c) => c.kind === 'water')).toBe(true);
    // From outside the fence: nothing but a repair, if it's worn.
    const r = frameOf(home).rect;
    expect(choresNear(s, { x: r.x0 - 3, z: r.z0 - 3 }, s.clock.minute)).toEqual([]);
  });
});

describe('alerts and warnings (PRD §6.2, §15.2)', () => {
  test('alerts warn before things become critical, and point at the place', () => {
    const { s, sheep, home } = zoo();
    sheep.stats.food = 50;
    let list = alertsOf(s, s.clock.minute);
    expect(list.find((a) => a.id === `hungry:${sheep.id}`)).toMatchObject({ key: 'alert.hungrySoon', level: 'warn', enclosure: home.id });
    expect(list.find((a) => a.key === 'alert.feederEmpty')).toMatchObject({ params: { food: 'hay' } });
    sheep.stats.food = 5;
    list = alertsOf(s, s.clock.minute);
    expect(list.find((a) => a.id === `hungry:${sheep.id}`)).toMatchObject({ key: 'alert.hungry', level: 'critical' });
    expect(list[0].level).toBe('critical');
    fallIll(sheep, 'cold', s.clock.minute);
    home.care.fence = 20;
    home.care.cleanliness = 40;
    list = alertsOf(s, s.clock.minute);
    expect(list.map((a) => a.key)).toEqual(expect.arrayContaining(['alert.ill', 'alert.fenceWearing', 'alert.dirty']));
    const w = warningsOf(s, s.clock.minute, list);
    expect(w.animals.get(sheep.id)).toMatchObject({ kind: 'hunger', level: 'critical' });
    expect(w.enclosures.get(home.id).map((x) => x.kind)).toEqual(expect.arrayContaining(['dirt', 'fence']));
  });

  test('a new zoo opens with alerts about the neglected sheep', () => {
    const s = createWorld({ seed: 2 });
    const keys = alertsOf(s, s.clock.minute).map((a) => a.key);
    expect(keys).toEqual(expect.arrayContaining(['alert.hungry', 'alert.thirsty', 'alert.ill', 'alert.dirty']));
  });
});

describe('behaviour (PRD §6.9)', () => {
  test('animals sleep at night; nocturnal ones are active at night and sleep by day', () => {
    const { s, sheep, empty } = zoo();
    const tapir = add(s, 'malayan-tapir', empty.id);
    const night = 10 * 1440 + 23 * 60;
    const noon = 10 * 1440 + 12 * 60;
    expect(asleepAt(sheep, night)).toBe(true);
    expect(asleepAt(sheep, noon)).toBe(false);
    expect(asleepAt(tapir, night)).toBe(false);
    expect(asleepAt(tapir, noon)).toBe(true);
    expect(activityOf(sheep, night).pose).toBe('sleep');
    expect(activityOf(tapir, night).pose).not.toBe('sleep');
  });

  test('just after eating or drinking an animal is at the feeder or the water point', () => {
    const { s, sheep } = zoo();
    const m = 10 * 1440 + 12 * 60;
    sheep.lastAte = m - 10;
    expect(activityOf(sheep, m)).toMatchObject({ pose: 'eat', at: 'feeder' });
    sheep.lastAte = null;
    sheep.lastDrank = m - 5;
    expect(activityOf(sheep, m)).toMatchObject({ pose: 'drink', at: 'water' });
    expect(s).toBeDefined();
  });
});

describe('saves', () => {
  test('a zoo with animals, illness, pregnancy and stock reloads identically', () => {
    const { s, sheep } = zoo();
    add(s, 'domestic-sheep', sheep.enclosure, 'male', 3, { stats: { happiness: 90, health: 100, food: 90, water: 90 } });
    sheep.stats.happiness = 90;
    run(s, 24 * 10);
    const text = serialize(s);
    expect(serialize(deserialize(text))).toBe(text);
  });

  test('a save from milestone 4 (version 1) loads into the new model', () => {
    const s = createWorld({ seed: 9 });
    const v1 = JSON.parse(serialize(s));
    v1.version = 1;
    delete v1.store;
    delete v1.remembered;
    delete v1.vetCalls;
    for (const p of v1.placements) {
      if (p.kind !== 'enclosure') continue;
      p.care = { cleanliness: 12, poop: 7, feeder: 0, water: 0, waterQuality: 30 };
      delete p.equipment;
      delete p.upgrade;
    }
    v1.animals = [{ id: 5, species: 'domestic-sheep', sex: 'female', name: null, seed: 1, enclosure: 3, bornMinute: 0, stats: { happiness: 22, health: 64, food: 8, water: 5 }, illness: { id: 'cold', severity: 'mild' } }];
    const loaded = deserialize(JSON.stringify(v1));
    const home = loaded.placements.find((p) => p.id === 3);
    expect(home.care.poop).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(home.care.feeder).toEqual({});
    expect(home.equipment).toEqual(['feeder', 'water']);
    expect(loaded.animals[0].traits.length).toBeGreaterThan(0);
    expect(loaded.store.food.hay).toBe(ECONOMY.startingFood.hay);
    expect(loaded.version).toBe(SAVE_VERSION);
    // And it runs.
    loaded.flags.tutorial = 'done';
    expect(() => run(loaded, 48)).not.toThrow();
  });

  test('the same zoo and the same hours give the same story', () => {
    const tell = () => {
      const z = zoo(33);
      add(z.s, 'domestic-sheep', z.home.id, 'male', 3);
      return JSON.stringify(run(z.s, 24 * 30)) + serialize(z.s);
    };
    expect(tell()).toBe(tell());
  });
});

describe('the shop for animals (PRD §11.5)', () => {
  test('food and medicine go into the storehouse for coins', () => {
    const { s } = zoo();
    s.coins = 110;
    expect(buyFood(s, 'meat', 10)).toMatchObject({ ok: true, cost: 80 });
    expect(s.store.food.meat).toBe(10);
    expect(buyMedicine(s, 'cold', 1)).toMatchObject({ ok: true, cost: ECONOMY.medicinePrice });
    expect(buyFood(s, 'meat', 10)).toMatchObject({ ok: false, reason: 'coins' });
  });
});

describe('an animal’s illness history', () => {
  test('keeps only the newest CARE.historyKept illnesses, so long games don’t bloat saves', () => {
    const s = createWorld({ seed: 6 });
    const a = s.animals[0];
    a.illness = null;
    a.history = [];
    const n = CARE.historyKept + 5;
    for (let i = 0; i < n; i++) {
      fallIll(a, 'cold', i * 100, 'mild');
      vetVisit(a, i * 100 + 50);
    }
    expect(a.illness).toBeNull();
    expect(a.history).toHaveLength(CARE.historyKept);
    // The newest stay, oldest first as before.
    expect(a.history.at(-1).minute).toBe((n - 1) * 100 + 50);
    expect(a.history[0].minute).toBe(5 * 100 + 50);
  });
});
