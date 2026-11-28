// Visitors (PRD §10) and the pieces they enjoy (PRD §11.5, §11.9): the whole-crowd model (count, spending, needs,
// happiness), emotions, incidents and guard coverage, and building facilities, decorations and landmarks.

import { describe, expect, test } from 'bun:test';
import { createAnimal } from '../src/core/animals.js';
import { checkPlace, isPiece, itemCost, piecePrice, placeItem, sellInfo, sellPlacement } from '../src/core/build.js';
import { choresNear, doChore } from '../src/core/chores.js';
import { reputationTarget, setPrice, visitorHappiness } from '../src/core/economy.js';
import { generateMap } from '../src/core/map.js';
import { buildPathNetwork } from '../src/core/paths.js';
import { unlocksAt } from '../src/core/progression.js';
import { addEntrance, createSession } from '../src/core/session.js';
import { hire, hiringList } from '../src/core/staff.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import {
  ATTRACTION_KINDS, crowdOf, emotionFor, emotionMix, EMOTIONS, incidentChance, incidentsHour, needScores, priceFactor, salesPrediction, sightsBonus, STAND_KINDS,
  standPrice, standsHappiness, standStep, ticketPrice, ticketStep, visitorMood,
} from '../src/core/visitors.js';
import { runHours } from '../src/core/zoo.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { ECONOMY } from '../src/data/economy.js';
import { FOOTPRINTS, kindsOf } from '../src/data/world.js';

const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const map = generateMap(6);

function zoo(goats = 4) {
  const s = createWorld({ seed: 6 });
  s.flags.tutorial = 'done';
  s.level = 50;
  s.coins = 2_000_000;
  s.store.level = 4;
  s.store.food.hay = 800;
  s.animals[0].illness = null;
  const pen = s.placements.filter((p) => p.kind === 'enclosure')[1];
  for (let i = 0; i < goats; i++) createAnimal(s, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: s.clock.minute - 3 * YEAR });
  for (const a of s.animals) a.breeding = false;
  return { s, pen };
}

/** Places a piece at the first spot that fits, scanning the start area outward. */
function build(s, id) {
  const net = buildPathNetwork(map, s.plots, s.placements);
  for (let r = 0; r < 40; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const rot of [0, 1, 2, 3]) {
          const spot = { x: 112 + dx, z: 222 + dz, rot };
          const res = placeItem(s, map, { kind: 'piece', id }, spot, net);
          if (res.ok) return res.placement;
        }
      }
    }
  }
  throw new Error(`no room for ${id}`);
}

describe('the crowd (PRD §10.1)', () => {
  test('visitors come in open hours, stay a few hours and leave at closing', () => {
    const { s } = zoo();
    runHours(s, 24 - (s.clock.minute / 60) % 24 + 12);
    const c = crowdOf(s);
    expect(c.inPark).toBeGreaterThan(0);
    expect(c.arrivals.length).toBeLessThanOrEqual(ECONOMY.stayHours);
    runHours(s, 10);
    expect(crowdOf(s).inPark).toBe(0);
    expect(s.ledger.days.at(-1).visitors).toBeGreaterThan(0);
  });

  test('stands sell to visitors: food, drinks and souvenirs earn coins, less the goods', () => {
    const { s } = zoo(8);
    for (const id of ['drinks', 'hotdog', 'souvenir']) build(s, id);
    runHours(s, 24 * 3);
    const m = s.ledger.month;
    expect(m.income.food).toBeGreaterThan(0);
    expect(m.income.souvenirs).toBeGreaterThan(0);
    // The goods are a share of each hour's sales, rounded hour by hour.
    const sales = m.income.food + m.income.souvenirs;
    expect(m.expenses.goods).toBeGreaterThan(sales * (ECONOMY.goods - 0.08));
    expect(m.expenses.goods).toBeLessThan(sales * (ECONOMY.goods + 0.08));
    expect(crowdOf(s).sales.drinks).toBeGreaterThan(0);
  });

  test('a stand serves at most its share of the day; the stands’ price step changes the price and the buyers', () => {
    expect(standPrice('hotdog', 2)).toBe(4);
    expect(standPrice('hotdog', 4)).toBe(Math.round(4 * 1.6));
    expect(standPrice('drinks', 0)).toBe(1);
    const cheap = zoo(8).s;
    const dear = zoo(8).s;
    build(cheap, 'drinks');
    build(dear, 'drinks');
    setPrice(cheap, 0, 'stands', 'drinks');
    setPrice(dear, 4, 'stands', 'drinks');
    runHours(cheap, 24 * 2);
    runHours(dear, 24 * 2);
    expect(crowdOf(cheap).sales.drinks).toBeGreaterThan(crowdOf(dear).sales.drinks);
    expect(visitorHappiness(cheap)).toBeGreaterThan(visitorHappiness(dear));
  });
});

describe('a price per stand type and attraction tickets (PRD §11.2, milestone 8b)', () => {
  test('each stand type has its own step: its sales and its share of the happiness follow it', () => {
    const fair = zoo(8).s;
    const mixed = zoo(8).s;
    for (const s of [fair, mixed]) for (const id of ['drinks', 'hotdog']) build(s, id);
    expect(setPrice(mixed, 0, 'stands', 'hotdog').ok).toBe(true);
    expect(setPrice(mixed, 4, 'stands', 'drinks').ok).toBe(true);
    expect(standStep(mixed, 'hotdog')).toBe(0);
    expect(standStep(mixed, 'coffee')).toBe(ECONOMY.fairStep);
    runHours(fair, 24 * 2);
    runHours(mixed, 24 * 2);
    expect(crowdOf(mixed).sales.hotdog).toBeGreaterThan(crowdOf(fair).sales.hotdog);
    expect(crowdOf(mixed).sales.drinks).toBeLessThan(crowdOf(fair).sales.drinks);
    // Half of each step's effect, averaged over the stands built: (+5 − 15) / 2 / 2.
    const h = ECONOMY.priceSteps.map((x) => x.happiness);
    expect(standsHappiness(mixed)).toBeCloseTo((h[0] + h[4]) / 2 / 2);
    expect(standsHappiness(fair)).toBe(0);
    expect(standsHappiness(createWorld({ seed: 6 }))).toBe(0);
  });

  test('setting a price checks its kind; only the entrance fee counts as the fee being set', () => {
    const { s } = zoo();
    expect(setPrice(s, 1, 'stands', 'carousel').ok).toBe(false);
    expect(setPrice(s, 1, 'tickets', 'hotdog').ok).toBe(false);
    expect(setPrice(s, 1, 'stands').ok).toBe(false);
    expect(setPrice(s, 9, 'stands', 'hotdog').ok).toBe(false);
    expect(setPrice(s, 3, 'tickets', 'carousel').ok).toBe(true);
    expect(ticketStep(s, 'carousel')).toBe(3);
    expect(s.flags.feeSet).toBeUndefined();
    expect(setPrice(s, 1).ok).toBe(true);
    expect(s.flags.feeSet).toBe(true);
    expect(s.prices.entrance).toBe(1);
    expect(s.prices.tickets.carousel).toBe(3);
  });

  test('a save with one stands step gives every type that step; tickets start fair; the steps round-trip', () => {
    const { s } = zoo();
    const old = JSON.parse(serialize(s));
    old.version = 4;
    old.prices = { entrance: 1, stands: 3 };
    const back = deserialize(JSON.stringify(old));
    for (const k of STAND_KINDS) expect(back.prices.stands[k]).toBe(3);
    for (const k of ATTRACTION_KINDS) expect(back.prices.tickets[k]).toBe(ECONOMY.fairStep);
    expect(back.prices.entrance).toBe(1);
    setPrice(back, 0, 'stands', 'coffee');
    setPrice(back, 4, 'tickets', 'show-arena');
    const again = deserialize(serialize(back));
    expect(again.prices).toEqual(back.prices);
    expect(again.prices.stands.coffee).toBe(0);
    expect(again.prices.stands.hotdog).toBe(3);
  });

  test('attractions sell tickets: income under its own category, riders and fun follow the price', () => {
    expect(ticketPrice('playground')).toBe(ECONOMY.attractions.playground.price);
    expect(ticketPrice('show-arena', 4)).toBe(Math.round(ECONOMY.attractions['show-arena'].price * 1.6));
    expect(ticketPrice('playground', 0)).toBe(1);
    // Reputation raises the fair prices a little, like the entrance fee's.
    expect(priceFactor(100)).toBeCloseTo(1 + ECONOMY.priceReputation);
    expect(standPrice('restaurant', 2, 100)).toBe(Math.round(10 * (1 + ECONOMY.priceReputation)));
    const cheap = zoo(8).s;
    const dear = zoo(8).s;
    for (const s of [cheap, dear]) build(s, 'playground');
    setPrice(cheap, 0, 'tickets', 'playground');
    setPrice(dear, 4, 'tickets', 'playground');
    expect(needScores(cheap, 400).fun).toBeGreaterThan(needScores(dear, 400).fun);
    runHours(cheap, 24 * 3);
    runHours(dear, 24 * 3);
    for (const s of [cheap, dear]) {
      expect(s.ledger.month.income.rides).toBeGreaterThan(0);
      expect(s.ledger.month.expenses.goods ?? 0).toBe(0);
    }
    expect(crowdOf(cheap).sales.playground).toBeGreaterThan(crowdOf(dear).sales.playground);
    // Income is riders × the ticket's price (which moves a little with reputation).
    const riders = crowdOf(dear).sales.playground;
    expect(dear.ledger.month.income.rides).toBeGreaterThanOrEqual(riders * ticketPrice('playground', 4, 0));
    expect(dear.ledger.month.income.rides).toBeLessThanOrEqual(riders * ticketPrice('playground', 4, 100));
  });

  test('each slider predicts the price and how many buy or ride a day at every step', () => {
    const { s } = zoo();
    build(s, 'hotdog');
    build(s, 'carousel');
    const stands = salesPrediction(s, 'stands', 'hotdog', 400);
    expect(stands.map((x) => x.price)).toEqual([0, 1, 2, 3, 4].map((i) => standPrice('hotdog', i, s.reputation)));
    expect(stands[2].change).toBe(0);
    expect(stands[0].perDay).toBeGreaterThan(stands[4].perDay);
    expect(stands[4].change).toBeLessThan(0);
    expect(stands[4].happiness).toBe(ECONOMY.priceSteps[4].happiness / 2);
    const rides = salesPrediction(s, 'tickets', 'carousel', 400);
    expect(rides[0].perDay).toBeGreaterThan(rides[4].perDay);
    expect(rides.every((x) => x.happiness === 0)).toBe(true);
    // At most what the stands there serve.
    expect(salesPrediction(s, 'stands', 'hotdog', 100000)[0].perDay).toBe(ECONOMY.stands.hotdog.serves);
  });
});

describe('needs and happiness (PRD §10.2)', () => {
  test('each need rises from its floor to 100 as facilities meet it', () => {
    const { s } = zoo();
    const before = needScores(s, 200);
    for (const need of Object.keys(ECONOMY.visitorNeeds)) expect(before[need]).toBe(ECONOMY.visitorNeeds[need].floor);
    build(s, 'hotdog');
    build(s, 'drinks');
    build(s, 'toilet');
    build(s, 'playground');
    for (let i = 0; i < 5; i++) build(s, 'bench');
    const after = needScores(s, 200);
    for (const need of Object.keys(ECONOMY.visitorNeeds)) expect(after[need]).toBe(100);
    expect(visitorMood(s, 200).happiness).toBeGreaterThan(visitorMood(createWorld({ seed: 6 }), 200).happiness + 25);
  });

  test('dirty toilets meet the need less; trees give shade to rest in', () => {
    const { s } = zoo();
    build(s, 'toilet');
    const clean = needScores(s, 600).toilet;
    crowdOf(s).toilets = 0;
    expect(needScores(s, 600).toilet).toBeLessThan(clean);
    const rest = needScores(s, 200).rest;
    for (let i = 0; i < 4; i++) build(s, 'tree');
    expect(needScores(s, 200).rest).toBeGreaterThan(rest);
  });

  test('unmet needs and litter lower happiness and name the reasons; happiness feeds reputation', () => {
    const { s } = zoo();
    const mood = visitorMood(s, 200);
    expect(mood.reasons.map((r) => r.id)).toEqual(expect.arrayContaining(['hunger', 'thirst', 'toilet']));
    crowdOf(s).litter = 100;
    const dirty = visitorMood(s, 200);
    expect(dirty.happiness).toBeLessThan(mood.happiness);
    expect(dirty.reasons.some((r) => r.id === 'litter')).toBe(true);
    const drivers = reputationTarget(s).drivers;
    expect(drivers.find((d) => d.id === 'visitors').value).toBe(visitorHappiness(s));
  });

  test('landmarks add a capped happiness bonus; decorations a smaller one', () => {
    const { s } = zoo();
    const base = visitorMood(s, 100).happiness;
    build(s, 'clock-tower');
    expect(sightsBonus(s).landmarks).toBe(ECONOMY.landmarkHappiness);
    for (const id of ['topiary-garden', 'windmill', 'lighthouse', 'pagoda', 'giraffe-statue', 'panda-statue']) build(s, id);
    expect(sightsBonus(s).landmarks).toBe(ECONOMY.landmarkCap);
    expect(visitorMood(s, 100).happiness).toBe(base + ECONOMY.landmarkCap);
    for (let i = 0; i < 40; i++) build(s, 'flowers');
    expect(sightsBonus(s).decorations).toBe(ECONOMY.decorationCap);
  });

  test('the emotion mix follows the needs; a seeded visitor shows one icon or none', () => {
    const { s } = zoo();
    const hungry = emotionMix(s);
    build(s, 'hotdog');
    build(s, 'restaurant');
    expect(emotionMix(s).hungry).toBeLessThan(hungry.hungry);
    const seen = new Set();
    let none = 0;
    for (let i = 0; i < 400; i++) {
      const e = emotionFor(hungry, i * 7919);
      if (e) seen.add(e);
      else none++;
    }
    expect([...seen].every((e) => EMOTIONS.includes(e))).toBe(true);
    expect(seen.has('hungry')).toBe(true);
    expect(none).toBeGreaterThan(100);
  });

  test('litter builds up without bins and janitors; bins catch most of it; the keeper can pick it up', () => {
    const a = zoo(10).s;
    const b = zoo(10).s;
    for (let i = 0; i < 4; i++) build(b, 'bin');
    runHours(a, 24 * 4);
    runHours(b, 24 * 4);
    expect(crowdOf(a).litter).toBeGreaterThan(crowdOf(b).litter * 2);
    a.keeper = { ...a.keeper, x: 120.5, z: 230.5 };
    const chore = choresNear(a, a.keeper, a.clock.minute).find((c) => c.kind === 'litter');
    expect(chore).toBeDefined();
    const before = crowdOf(a).litter;
    expect(doChore(a, chore, a.clock.minute).ok).toBe(true);
    expect(crowdOf(a).litter).toBeLessThan(before);
  });
});

describe('incidents and guards (PRD §10.3)', () => {
  test('the hourly chance grows with the crowd and drops where a guard covers', () => {
    expect(incidentChance(0, false)).toBe(0);
    expect(incidentChance(200, false)).toBeGreaterThan(incidentChance(50, false));
    expect(incidentChance(200, true)).toBeCloseTo(incidentChance(200, false) * (1 - ECONOMY.guardCut));
    expect(incidentChance(1e6, false)).toBe(ECONOMY.incidentCap);
  });

  test('over a busy season, incidents happen at about the odds, far fewer with guards, and the animal knows why', () => {
    const inPark = 400;
    const count = (guards) => {
      const { s } = zoo(10);
      for (let i = 0; i < guards; i++) hire(s, hiringList(s).filter((c) => c.role === 'guard')[i].id);
      const events = [];
      const day0 = Math.ceil(s.clock.minute / MINUTES_PER_DAY);
      for (let d = day0; d < day0 + 120; d++) {
        for (let h = 9; h < 18; h++) {
          const hour = d * 24 + h;
          crowdOf(s).inPark = inPark;
          events.push(...incidentsHour(s, hour, hour * 60));
        }
      }
      return { s, incidents: events.filter((e) => e.type === 'incident'), hours: 120 * 9 };
    };
    const open = count(0);
    const guarded = count(2);
    // Two enclosures with animals, every open hour.
    const expected = incidentChance(inPark, false) * open.hours * 2;
    expect(open.incidents.length).toBeGreaterThan(expected * 0.5);
    expect(open.incidents.length).toBeLessThan(expected * 1.5);
    expect(guarded.incidents.length).toBeLessThan(open.incidents.length * 0.4);
    const e = open.incidents.at(-1);
    expect(['feeding', 'litter', 'glass']).toContain(e.kind);
    const animal = open.s.animals.find((a) => a.id === e.animal);
    expect(animal.incident.kind).toBe(e.kind);
  });
});

describe('facilities, decorations and landmarks (PRD §11.5, §11.9)', () => {
  test('every piece has a footprint, a price and an unlock level; the storehouse isn’t sold twice', () => {
    for (const group of ['facility', 'decoration', 'landmark']) {
      for (const id of kindsOf(group)) {
        if (id === 'storehouse') {
          expect(isPiece(id)).toBe(false);
          continue;
        }
        expect(isPiece(id)).toBe(true);
        expect(piecePrice(id)).toBeGreaterThan(0);
      }
    }
    for (const l of ECONOMY.landmarks) {
      expect(l.price).toBeGreaterThanOrEqual(50000);
      expect(l.price).toBeLessThanOrEqual(500000);
    }
    expect(ECONOMY.landmarks.length).toBeGreaterThanOrEqual(15);
    expect(ECONOMY.facilities.carousel).toEqual({ price: 3000, upkeep: 150 });
  });

  test('pieces cost coins only; they unlock by level; a landmark is one of a kind', () => {
    const { s } = zoo();
    expect(itemCost(s, { kind: 'piece', id: 'clock-tower' })).toEqual({ stars: 0, coins: 50000 });
    const stars = s.stars;
    const coins = s.coins;
    build(s, 'clock-tower');
    expect(s.stars).toBe(stars);
    expect(coins - s.coins).toBe(50000);
    expect(checkPlace(s, map, { kind: 'piece', id: 'clock-tower' }, { x: 100, z: 200, rot: 0 })).toMatchObject({ ok: false, reason: 'owned' });
    s.level = 1;
    expect(checkPlace(s, map, { kind: 'piece', id: 'toilet' }, { x: 100, z: 200, rot: 0 })).toMatchObject({ ok: false, reason: 'level', level: 2 });
    expect(unlocksAt(10)).toEqual(expect.arrayContaining([{ kind: 'landmark', id: 'clock-tower' }]));
    expect(unlocksAt(2)).toEqual(expect.arrayContaining([{ kind: 'facility', id: 'toilet' }]));
  });

  test('decorations need no path; facilities connect to one', () => {
    const { s } = zoo();
    const f = build(s, 'flowers');
    const net = buildPathNetwork(map, s.plots, s.placements);
    expect(net.routes.has(f.id)).toBe(false);
    expect(FOOTPRINTS.flowers.path).toBe(false);
    const stand = build(s, 'coffee');
    expect(buildPathNetwork(map, s.plots, s.placements).routes.has(stand.id)).toBe(true);
  });

  test('pieces sell for half; facilities and decorations pay monthly upkeep', () => {
    const { s } = zoo();
    const t = build(s, 'toilet');
    expect(sellInfo(s, map, t.id)).toEqual({ ok: true, refund: 300 });
    const coins = s.coins;
    expect(sellPlacement(s, map, t.id).ok).toBe(true);
    expect(s.coins - coins).toBe(300);
    build(s, 'restaurant');
    runHours(s, 24 * 8);
    const upkeep = s.ledger.months.reduce((t2, m) => t2 + (m.expenses.upkeep ?? 0), 0);
    expect(upkeep).toBeGreaterThanOrEqual(ECONOMY.facilities.restaurant.upkeep);
  });
});

describe('the entrance: the trophy shelf and the conservation wall', () => {
  test('a new zoo has both by the gate; they can’t be moved or sold', () => {
    const s = createWorld({ seed: 6 });
    const shelf = s.placements.find((p) => p.kind === 'trophy-shelf');
    const wall = s.placements.find((p) => p.kind === 'conservation-wall');
    expect(shelf && wall).toBeTruthy();
    expect(s.animals[0].id).toBe(5);
    const net = buildPathNetwork(map, s.plots, s.placements);
    expect(net.failed).toEqual([]);
    expect(sellInfo(s, map, shelf.id)).toMatchObject({ ok: false, reason: 'fixed' });
    const session = createSession(s, { map });
    expect(session.checkMove(wall.id, { x: wall.x + 1, z: wall.z, rot: 1 })).toMatchObject({ ok: false, reason: 'fixed' });
  });

  test('a zoo from before milestone 8 gets them when it loads, where the ground is free', () => {
    const s = createWorld({ seed: 6 });
    s.placements = s.placements.filter((p) => p.kind !== 'trophy-shelf' && p.kind !== 'conservation-wall');
    const old = deserialize(serialize({ ...s, version: 3 }));
    expect(old.staff).toEqual([]);
    addEntrance(old, map);
    expect(old.placements.filter((p) => p.kind === 'trophy-shelf')).toHaveLength(1);
    expect(old.placements.filter((p) => p.kind === 'conservation-wall')).toHaveLength(1);
    addEntrance(old, map);
    expect(old.placements.filter((p) => p.kind === 'trophy-shelf')).toHaveLength(1);
  });
});
