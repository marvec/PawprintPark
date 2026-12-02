// Events (PRD §13, milestone 9): seasons and weather, escapes through broken fences and catching them, the yearly
// welfare inspector, and real-world holidays. Every test runs the real core on a seeded zoo; the odds and outcomes
// come out the same on every run.

import { describe, expect, test } from 'bun:test';
import { alertsOf } from '../src/core/alerts.js';
import { createAnimal } from '../src/core/animals.js';
import { checkPlace, placeItem, sellPlacement } from '../src/core/build.js';
import { tickHour } from '../src/core/care.js';
import { bestChore, CHORES, choresNear, doChore } from '../src/core/chores.js';
import { reputationTarget, visitorsPerDay } from '../src/core/economy.js';
import { callTranquilliser, canCatch, catchAnimal, escapedOf, escapesHour, letOut, tranquilliserCost } from '../src/core/escapes.js';
import { holidayOfDate, holidayOn, holidaySeasonKey, seasonalOf } from '../src/core/holidays.js';
import { forceInspection, gradeOf, inspect, inspectionGrades, inspectionVisit, inspectorHere } from '../src/core/inspection.js';
import { generateMap } from '../src/core/map.js';
import { canPart, moveAnimal } from '../src/core/market.js';
import { feltTemperature } from '../src/core/needs.js';
import { buildPathNetwork } from '../src/core/paths.js';
import { progressOf } from '../src/core/progression.js';
import { hire, hiringList, staffHour } from '../src/core/staff.js';
import { canCallVet } from '../src/core/illness.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY, MINUTES_PER_HOUR, MONTH_TEMPS, temperatureAt } from '../src/core/time.js';
import { escapeFear, incidentsHour, sightsBonus, visitorMood } from '../src/core/visitors.js';
import { forceWeather, outdoorTemperature, weatherAt, weatherOn } from '../src/core/weather.js';
import { runHour, runHours } from '../src/core/zoo.js';
import { CARE } from '../src/data/animals.js';
import { ECONOMY } from '../src/data/economy.js';
import { WEATHER } from '../src/data/world.js';

const SEED = 6;
const map = generateMap(SEED);
const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;

/** The sheep's pen and the second starting pen, with goats (or a lion), past the tutorial with coins and food. */
function zoo({ lion = false } = {}) {
  const s = createWorld({ seed: SEED });
  s.flags.tutorial = 'done';
  s.level = 20;
  s.coins = 100000;
  s.store.level = 4;
  s.store.food.hay = 600;
  s.store.food.meat = 600;
  s.animals[0].illness = null;
  const [sheepPen, pen] = s.placements.filter((p) => p.kind === 'enclosure');
  const species = lion ? 'lion' : 'domestic-goat';
  for (let i = 0; i < (lion ? 2 : 4); i++) createAnimal(s, { species, sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: s.clock.minute - 3 * YEAR });
  for (const a of s.animals) a.breeding = false;
  return { s, sheepPen, pen, sheep: s.animals[0], residents: s.animals.filter((a) => a.enclosure === pen.id) };
}

const hireRole = (s, role) => {
  const r = hire(s, hiringList(s).find((x) => x.role === role).id);
  expect(r.ok).toBe(true);
  return r.staff;
};

/** A minute in a month (0–11) of year 1, at an hour. */
const inMonth = (month, day = 3, hour = 12) => (month * 7 + day) * MINUTES_PER_DAY + hour * MINUTES_PER_HOUR;

describe('seasons and weather (PRD §13.4)', () => {
  test('the weather is one kind a day from the seed, the same every time; another seed has its own', () => {
    const a = Array.from({ length: DAYS_PER_YEAR * 3 }, (_, d) => weatherOn(SEED, d));
    expect(Array.from({ length: DAYS_PER_YEAR * 3 }, (_, d) => weatherOn(SEED, d))).toEqual(a);
    const b = Array.from({ length: DAYS_PER_YEAR * 3 }, (_, d) => weatherOn(SEED + 1, d));
    expect(b).not.toEqual(a);
    for (const w of a) expect(['sun', 'rain', 'snow', 'heat']).toContain(w);
  });

  test('a month too warm for snow gets exactly its rain odds (the snow odds turn to sun, not rain)', () => {
    for (const month of [2, 10]) {
      expect(MONTH_TEMPS[month]).toBeGreaterThan(WEATHER.snowBelow);
      expect(WEATHER.snow[month]).toBeGreaterThan(0);
      let rain = 0;
      let n = 0;
      for (let seed = 1; seed <= 600; seed++) {
        for (let d = month * 7; d < month * 7 + 7; d++, n++) if (weatherOn(seed, d) === 'rain') rain++;
      }
      expect(Math.abs(rain / n - WEATHER.rain[month])).toBeLessThan(0.03);
    }
  });

  test('seasons drive it: snow only in the cold months, heat waves in summer and in spells, sun most often', () => {
    const count = { sun: 0, rain: 0, snow: 0, heat: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      for (let d = 0; d < DAYS_PER_YEAR; d++) {
        const w = weatherOn(seed, d);
        const month = Math.floor(d / 7);
        count[w]++;
        if (w === 'snow') expect(MONTH_TEMPS[month]).toBeLessThanOrEqual(WEATHER.snowBelow);
        if (w === 'heat') expect(MONTH_TEMPS[month]).toBeGreaterThanOrEqual(17);
      }
      // A heat wave lasts its whole spell.
      for (let spell = 0; spell < DAYS_PER_YEAR / WEATHER.heatSpell; spell++) {
        const days = [0, 1, 2].map((i) => weatherOn(seed, spell * WEATHER.heatSpell + i) === 'heat');
        expect(days.every((h) => h === days[0])).toBe(true);
      }
    }
    expect(count.sun).toBeGreaterThan(count.rain);
    expect(count.snow).toBeGreaterThan(0);
    expect(count.heat).toBeGreaterThan(0);
  });

  test('the weather shifts the temperature: a heat wave is hot, snow and rain colder', () => {
    const { s } = zoo();
    const m = inMonth(6, 3, 15);
    s.clock.minute = m;
    for (const w of ['sun', 'rain', 'snow', 'heat']) {
      forceWeather(s, w);
      expect(weatherAt(s)).toBe(w);
      expect(outdoorTemperature(s)).toBeCloseTo(temperatureAt(m) + WEATHER.temp[w], 5);
    }
    // A forced day ends at midnight.
    expect(weatherAt(s, m + MINUTES_PER_DAY)).toBe(weatherOn(SEED, Math.floor(m / MINUTES_PER_DAY) + 1));
    expect(forceWeather(s, 'fog').ok).toBe(false);
  });

  test('the weather changes how many visitors come (economy.md §2.2)', () => {
    const { s } = zoo();
    const by = {};
    for (const w of ['sun', 'heat', 'rain', 'snow']) {
      forceWeather(s, w);
      by[w] = visitorsPerDay(s);
    }
    for (const w of ['heat', 'rain', 'snow']) expect(by[w] / by.sun).toBeCloseTo(ECONOMY.weatherVisitors[w], 6);
    expect(by.snow).toBeLessThan(by.rain);
  });

  test('animals feel it: a heat wave is too hot for a polar bear without a cooler; rain chills them without a shelter', () => {
    const { s, pen } = zoo();
    s.clock.minute = inMonth(6, 3, 15);
    const polar = { ...pen, biome: 'polar', equipment: ['feeder', 'water'] };
    forceWeather(s, 'sun');
    const sunny = feltTemperature(s, polar, 'polar-bear', s.clock.minute);
    forceWeather(s, 'heat');
    const hot = feltTemperature(s, polar, 'polar-bear', s.clock.minute);
    expect(hot.off).toBeGreaterThan(sunny.off);
    expect(hot.off).toBeGreaterThan(CARE.extremeDegrees);
    expect(feltTemperature(s, { ...polar, equipment: ['feeder', 'water', 'cooler', 'cooler', 'shelter'] }, 'polar-bear', s.clock.minute).off).toBeLessThan(hot.off);
    // Winter rain: a goat without a shelter feels it, with one it doesn't.
    s.clock.minute = inMonth(0, 3, 6);
    forceWeather(s, 'rain');
    const wet = feltTemperature(s, pen, 'domestic-goat', s.clock.minute);
    const dry = feltTemperature(s, { ...pen, equipment: [...pen.equipment, 'shelter'] }, 'domestic-goat', s.clock.minute);
    expect(wet.wet).toBe(true);
    expect(dry.wet).toBe(false);
    expect(dry.felt).toBeGreaterThan(wet.felt);
    // The Reptile House keeps its own warmth whatever the weather.
    forceWeather(s, 'snow');
    expect(feltTemperature(s, { ...pen, biome: 'reptile-house' }, 'green-iguana', s.clock.minute)).toMatchObject({ felt: 28, wet: false });
  });

  test('heatstroke and frostbite come from extremes, and the right equipment prevents them', () => {
    const count = (equipment, month, weather, species) => {
      const { s, pen } = zoo();
      pen.equipment = equipment;
      for (const a of s.animals.filter((x) => x.enclosure === pen.id)) a.species = species;
      let ill = 0;
      for (let h = 0; h < 24 * 7; h++) {
        const minute = inMonth(month, 0, 0) + h * MINUTES_PER_HOUR;
        s.clock.minute = minute;
        forceWeather(s, weather);
        for (const a of s.animals) {
          a.illness = null;
          a.stats.food = 100;
          a.stats.water = 100;
        }
        ill += tickHour(s, Math.floor(minute / MINUTES_PER_HOUR)).filter((e) => e.type === 'ill' && (e.illness === 'heatstroke' || e.illness === 'frostbite')).length;
      }
      return ill;
    };
    // A week of heat wave for polar bears outdoors in July, then with coolers and a shelter.
    expect(count(['feeder', 'water'], 6, 'heat', 'polar-bear')).toBeGreaterThan(0);
    expect(count(['feeder', 'water', 'cooler', 'cooler', 'shelter'], 6, 'heat', 'polar-bear')).toBe(0);
    // A week of January snow for iguanas outdoors, then with heaters and a shelter.
    expect(count(['feeder', 'water'], 0, 'snow', 'green-iguana')).toBeGreaterThan(0);
    expect(count(['feeder', 'water', 'heater', 'heater', 'shelter'], 0, 'snow', 'green-iguana')).toBe(0);
  });
});

describe('escapes (PRD §13.2)', () => {
  test('only a broken fence lets animals out, about once in 1 / escapeChance hours, never from a house or in the tutorial', () => {
    const { s, pen } = zoo();
    const hours = (from, n) => {
      let out = 0;
      for (let h = from; h < from + n; h++) {
        const e = escapesHour(s, h);
        out += e.length;
        for (const a of escapedOf(s)) a.escape = null;
      }
      return out;
    };
    const start = Math.floor(s.clock.minute / MINUTES_PER_HOUR);
    expect(hours(start, 500)).toBe(0);
    pen.care.broken = true;
    const n = hours(start, 2000);
    expect(n).toBeGreaterThan(2000 * CARE.escapeChance * 0.7);
    expect(n).toBeLessThan(2000 * CARE.escapeChance * 1.3);
    // The same hours give the same escapes.
    expect(hours(start, 2000)).toBe(n);
    expect(escapesHour(s, start, true)).toEqual([]);
    pen.biome = 'reptile-house';
    expect(hours(start, 500)).toBe(0);
  });

  test('one animal at a time: it waits on the path in front, reputation drops and visitors leave', () => {
    const { s, pen } = zoo();
    s.clock.minute = inMonth(3, 2, 13);
    s.crowd.arrivals = [40, 40, 40];
    s.crowd.inPark = 120;
    const rep = s.reputation;
    const goat = s.animals.find((a) => a.enclosure === pen.id);
    const e = letOut(s, goat, s.clock.minute);
    expect(e).toMatchObject({ type: 'escape', animal: goat.id, enclosure: pen.id, dangerous: false, left: 30 });
    expect(s.crowd.inPark).toBe(90);
    expect(s.reputation).toBe(rep - ECONOMY.escapeRep.ordinary);
    expect(progressOf(s).year.escapes).toBe(1);
    // Outside the footprint, in front of the enclosure.
    const r = { x0: pen.x, z0: pen.z };
    expect(goat.escape.z).toBeGreaterThan(r.z0);
    expect(letOut(s, goat, s.clock.minute)).toBeNull();
    // While it's out the crowd is frightened, and it says why.
    expect(escapeFear(s)).toBe(ECONOMY.escapeMood.ordinary);
    expect(visitorMood(s).reasons.some((x) => x.id === 'escape')).toBe(true);
    // The reputation drop fades over a year, like a boost.
    expect(reputationTarget(s).target).toBeLessThan(reputationTarget({ ...s, progress: { ...s.progress, boosts: [] } }).target);
    // A broken fence with an animal out lets no second one out.
    pen.care.broken = true;
    for (let h = 0; h < 200; h++) escapesHour(s, Math.floor(s.clock.minute / 60) + h);
    expect(escapedOf(s)).toHaveLength(1);
  });

  test('an animal on the loose eats and drinks nothing, its happiness falls, and it can’t be sold or moved', () => {
    const { s, pen, sheepPen } = zoo();
    const goat = s.animals.find((a) => a.enclosure === pen.id);
    const other = s.animals.find((a) => a.enclosure === pen.id && a !== goat);
    pen.care.feeder = { hay: 40 };
    letOut(s, goat, s.clock.minute);
    for (const a of [goat, other]) {
      a.stats.food = 30;
      a.stats.water = 30;
      a.stats.happiness = 80;
    }
    runHours(s, 6);
    expect(goat.stats.food).toBeLessThan(30);
    expect(goat.stats.water).toBeLessThan(30);
    expect(other.stats.food).toBeGreaterThan(30);
    expect(goat.stats.happiness).toBeLessThan(other.stats.happiness);
    expect(canPart(s, goat.id)).toMatchObject({ ok: false, reason: 'escaped' });
    expect(moveAnimal(s, goat.id, sheepPen.id)).toEqual({ ok: false, reason: 'escaped' });
    expect(alertsOf(s, s.clock.minute).find((a) => a.id === `escape:${goat.id}`)).toMatchObject({ kind: 'escape', level: 'critical', key: 'alert.escaped' });
  });

  test('the keeper catches it by walking up and holding the action button; a dangerous one needs a guard or the vet', () => {
    const { s, pen } = zoo();
    const goat = s.animals.find((a) => a.enclosure === pen.id);
    letOut(s, goat, s.clock.minute);
    // Beside it on the path (the pen faces west: along the path is along z).
    const keeper = { x: goat.escape.x, z: goat.escape.z + 1.2 };
    const c = bestChore(s, keeper, s.clock.minute);
    expect(c).toMatchObject({ kind: 'catch', animal: goat.id, ok: true });
    expect(CHORES.catch.hold).toBe(true);
    // Too far away: nothing to catch.
    expect(choresNear(s, { x: goat.escape.x + 8, z: goat.escape.z + 8 }, s.clock.minute).some((x) => x.kind === 'catch')).toBe(false);
    const r = doChore(s, c, s.clock.minute);
    expect(r).toMatchObject({ ok: true, xp: CHORES.catch.xp, event: { type: 'caught', animal: goat.id, by: 'keeper' } });
    expect(goat.escape).toBeNull();
    expect(doChore(s, c, s.clock.minute).ok).toBe(false);

    const { s: s2, pen: den } = zoo({ lion: true });
    const lion = s2.animals.find((a) => a.enclosure === den.id);
    letOut(s2, lion, s2.clock.minute);
    expect(canCatch(lion)).toEqual({ ok: false, reason: 'dangerous' });
    const near = choresNear(s2, { x: lion.escape.x, z: lion.escape.z + 1 }, s2.clock.minute).find((x) => x.kind === 'catch');
    expect(near).toMatchObject({ ok: false, reason: 'dangerous' });
    expect(alertsOf(s2, s2.clock.minute).find((a) => a.id === `escape:${lion.id}`).key).toBe('alert.escapedDangerous');
    // The crowd is more frightened, and more of it leaves.
    expect(escapeFear(s2)).toBe(ECONOMY.escapeMood.dangerous);
  });

  test('guards on shift catch any animal in their zone; staff vets catch with a tranquilliser', () => {
    const { s, pen } = zoo({ lion: true });
    const lion = s.animals.find((a) => a.enclosure === pen.id);
    const day = Math.floor(s.clock.minute / MINUTES_PER_DAY) + 1;
    s.clock.minute = day * MINUTES_PER_DAY + 9 * MINUTES_PER_HOUR;
    letOut(s, lion, s.clock.minute);
    const g = hireRole(s, 'guard');
    const events = runHour(s, day * 24 + 10);
    expect(events.find((e) => e.type === 'caught')).toMatchObject({ animal: lion.id, by: 'guard', staff: g.id });
    expect(lion.escape).toBeNull();

    const { s: s2, pen: den } = zoo({ lion: true });
    const lion2 = s2.animals.find((a) => a.enclosure === den.id);
    s2.clock.minute = day * MINUTES_PER_DAY + 9 * MINUTES_PER_HOUR;
    letOut(s2, lion2, s2.clock.minute);
    hireRole(s2, 'vet');
    expect(runHour(s2, day * 24 + 10).find((e) => e.type === 'caught')).toMatchObject({ animal: lion2.id, by: 'vet' });
    // Off shift, nobody comes.
    const { s: s3, pen: den3 } = zoo({ lion: true });
    const lion3 = s3.animals.find((a) => a.enclosure === den3.id);
    letOut(s3, lion3, day * MINUTES_PER_DAY + 2 * MINUTES_PER_HOUR);
    hireRole(s3, 'guard');
    expect(runHour(s3, day * 24 + 3).some((e) => e.type === 'caught')).toBe(false);
  });

  test('the vet called out with a tranquilliser costs more than a visit, arrives later and catches it', () => {
    const { s, pen } = zoo({ lion: true });
    const lion = s.animals.find((a) => a.enclosure === pen.id);
    letOut(s, lion, s.clock.minute);
    const coins = s.coins;
    const r = callTranquilliser(s, lion, s.clock.minute);
    expect(r).toMatchObject({ ok: true, cost: tranquilliserCost('lion') });
    expect(tranquilliserCost('lion')).toBeGreaterThan(ECONOMY.vetBase);
    expect(s.coins).toBe(coins - r.cost);
    expect(callTranquilliser(s, lion, s.clock.minute).reason).toBe('called');
    expect(alertsOf(s, s.clock.minute).find((a) => a.id === `escape:${lion.id}`).key).toBe('alert.escapedVet');
    const hour = Math.floor(s.clock.minute / MINUTES_PER_HOUR);
    const events = runHours(s, ECONOMY.vetDelayHours);
    expect(events.find((e) => e.type === 'caught')).toMatchObject({ animal: lion.id, by: 'vet' });
    expect(lion.escape).toBeNull();
    expect(Math.floor(s.clock.minute / MINUTES_PER_HOUR)).toBe(hour + ECONOMY.vetDelayHours);
    // Back home, no call: nothing to tranquillise.
    expect(callTranquilliser(s, lion, s.clock.minute).reason).toBe('home');
  });

  test('a zoo left alone with broken fences has escapes; with a janitor and a guard on the staff it has almost none', () => {
    const season = (staff) => {
      const { s } = zoo();
      for (const r of staff) hireRole(s, r);
      for (const p of s.placements.filter((q) => q.kind === 'enclosure')) p.care.fence = 15;
      return runHours(s, 24 * 21).filter((e) => e.type === 'escape').length;
    };
    const alone = season([]);
    expect(alone).toBeGreaterThan(0);
    expect(season(['janitor', 'guard'])).toBeLessThan(alone);
  });

  test('an animal on the loose is saved and loaded with where it is', () => {
    const { s, pen } = zoo();
    const goat = s.animals.find((a) => a.enclosure === pen.id);
    letOut(s, goat, s.clock.minute);
    callTranquilliser(s, goat, s.clock.minute);
    const back = deserialize(serialize(s));
    expect(back.animals.find((a) => a.id === goat.id).escape).toEqual(goat.escape);
    expect(back.vetCalls).toEqual(s.vetCalls);
    // An older save's animals are home.
    const old = JSON.parse(serialize(s));
    old.version = 5;
    for (const a of old.animals) delete a.escape;
    expect(deserialize(JSON.stringify(old)).animals.every((a) => a.escape === null)).toBe(true);
  });
});

describe('animals on the loose are not at home', () => {
  test('they don’t fight the animals at home, and a staff vet doesn’t treat them there', () => {
    const { s, pen, residents } = zoo();
    const lion = createAnimal(s, { species: 'lion', sex: 'male', enclosure: pen.id, bornMinute: s.clock.minute - 3 * YEAR });
    lion.escape = { minute: s.clock.minute, x: 0, z: 0 };
    const start = Math.floor(s.clock.minute / MINUTES_PER_HOUR);
    for (let h = start + 1; h <= start + 200; h++) {
      const events = tickHour(s, h);
      expect(events.some((e) => e.cause === 'fight' || (e.type === 'ill' && e.illness === 'injury'))).toBe(false);
    }
    for (const g of residents) expect(g.illness?.id).not.toBe('injury');
    // A staff vet on shift passes an escaped, sick animal by.
    const vet = hireRole(s, 'vet');
    const goat = residents[0];
    goat.escape = { minute: s.clock.minute, x: 0, z: 0 };
    goat.illness = { id: 'infection', severity: 'serious', visits: 0, needed: 0, since: s.clock.minute, stageSince: s.clock.minute, nextCheck: null };
    const noon = Math.floor(s.clock.minute / MINUTES_PER_DAY) * 24 + 24 + 12;
    expect(staffHour(s, noon).filter((e) => e.animal === goat.id)).toEqual([]);
    expect(goat.illness.visits).toBe(0);
    expect(vet.carry).toBeGreaterThan(0);
  });

  test('a tranquilliser on its way is not a vet call for an illness', () => {
    const { s, residents } = zoo();
    const goat = residents[0];
    goat.illness = { id: 'infection', severity: 'serious', visits: 0, needed: 0, since: s.clock.minute, stageSince: s.clock.minute, nextCheck: null };
    s.vetCalls.push({ animal: goat.id, arrive: s.clock.minute + 120, kind: 'tranquilliser' });
    expect(canCallVet(s, goat).ok).toBe(true);
    s.vetCalls.push({ animal: goat.id, arrive: s.clock.minute + 60 });
    expect(canCallVet(s, goat)).toMatchObject({ ok: false, reason: 'called' });
  });
});

describe('the welfare inspector (PRD §13.3)', () => {
  test('comes once a year on a day and hour from the seed, never in a new zoo’s first week', () => {
    const { s } = zoo();
    const visits = [0, 1, 2, 3].map((y) => inspectionVisit(s, y));
    expect([0, 1, 2, 3].map((y) => inspectionVisit(s, y))).toEqual(visits);
    for (const v of visits) {
      expect(Math.floor(v.arrive / YEAR)).toBe(v.year);
      expect(v.leave - v.arrive).toBe(ECONOMY.inspectionHours * MINUTES_PER_HOUR);
      expect(ECONOMY.inspectionArrive).toContain((v.arrive % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
    }
    expect(visits[0].arrive).toBeGreaterThanOrEqual(s.clock.minute + (ECONOMY.inspectionGrace - 1) * MINUTES_PER_DAY);
    expect(new Set(visits.map((v) => v.arrive % YEAR)).size).toBeGreaterThan(1);
    expect(inspectorHere(s, visits[1].arrive + 60)).toMatchObject({ year: 1 });
    expect(inspectorHere(s, visits[1].leave)).toBeNull();
  });

  test('a year of play brings exactly one visit: they arrive, and grade the zoo when they leave', () => {
    const { s } = zoo();
    hireRole(s, 'caretaker');
    hireRole(s, 'janitor');
    const v = inspectionVisit(s, 1);
    s.clock.minute = YEAR;
    const events = runHours(s, DAYS_PER_YEAR * 24);
    expect(events.filter((e) => e.type === 'inspector')).toHaveLength(1);
    const report = events.filter((e) => e.type === 'inspection');
    expect(report).toHaveLength(1);
    expect(report[0]).toMatchObject({ year: 1, minute: v.leave });
    expect(s.inspection).toBe(report[0].score);
    expect(reputationTarget(s).drivers.find((d) => d.id === 'inspection').value).toBe(report[0].score);
    expect(progressOf(s).inspections).toHaveLength(1);
  });

  test('grades welfare, cleanliness and safety; broken fences, escapes and incidents cost safety', () => {
    const { s, pen } = zoo();
    const clean = inspectionGrades(s);
    expect(clean.safetyNotes).toEqual([]);
    expect(clean.safety).toBe(100);
    expect(clean.score).toBe(Math.round((clean.welfare + clean.cleanliness + clean.safety) / 3));
    pen.care.broken = true;
    progressOf(s).year.incidents = 4;
    letOut(s, s.animals.find((a) => a.enclosure === pen.id), s.clock.minute);
    const g = inspectionGrades(s);
    const S = ECONOMY.safety;
    expect(g.safety).toBe(100 - S.broken - S.escape - S.out - 4 * S.incident);
    expect(g.safetyNotes.map((n) => n.id)).toEqual(['broken', 'escapes', 'out', 'incidents']);
    pen.care.cleanliness = 10;
    expect(inspectionGrades(s).cleanliness).toBeLessThan(g.cleanliness);
    for (const a of s.animals) a.stats.happiness = 10;
    expect(inspectionGrades(s).welfare).toBeLessThan(g.welfare);
    // Dangerous animals without a guard lose safety points too.
    const { s: s2 } = zoo({ lion: true });
    expect(inspectionGrades(s2).safetyNotes.map((n) => n.id)).toEqual(['guards']);
    hireRole(s2, 'guard');
    expect(inspectionGrades(s2).safetyNotes).toEqual([]);
  });

  test('a good grade gives stars, reputation and XP; a bad one a fine and lost reputation', () => {
    const { s } = zoo();
    for (const a of s.animals) Object.assign(a.stats, { happiness: 100, health: 100 });
    const stars = s.stars;
    const rep = s.reputation;
    const good = inspect(s, s.clock.minute);
    expect(good[0]).toMatchObject({ type: 'inspection', grade: 'A', stars: 10, rep: 6, xp: 300, fine: 0 });
    expect(s.stars).toBe(stars + 10 + (good.find((e) => e.type === 'level')?.stars ?? 0) * 0);
    expect(s.reputation).toBe(Math.min(100, rep + 6));
    expect(good.some((e) => e.type === 'xp' && e.xp === 300)).toBe(true);

    const { s: b } = zoo();
    for (const a of b.animals) Object.assign(a.stats, { happiness: 5, health: 5 });
    for (const p of b.placements.filter((q) => q.kind === 'enclosure')) Object.assign(p.care, { cleanliness: 0, broken: true });
    progressOf(b).year.escapes = 3;
    const coins = b.coins;
    const brep = b.reputation;
    const bad = inspect(b, b.clock.minute)[0];
    expect(bad.grade).toBe('F');
    expect(bad.fine).toBe(ECONOMY.inspectionGrades.at(-1).fine + ECONOMY.inspectionGrades.at(-1).fineLevel * b.level);
    expect(b.coins).toBe(coins - bad.fine);
    expect(b.ledger.month.expenses.fines).toBe(bad.fine);
    expect(b.reputation).toBe(brep - 6);
    // Every score has a letter.
    expect([100, 85, 84, 70, 55, 40, 39, 0].map((x) => gradeOf(x).grade)).toEqual(['A', 'A', 'B', 'B', 'C', 'D', 'F', 'F']);
  });

  test('the dev helper brings the inspector now; they grade after the usual hours; none in the tutorial', () => {
    const { s } = zoo();
    const v = forceInspection(s);
    expect(inspectorHere(s)).toMatchObject({ forced: true });
    const events = runHours(s, ECONOMY.inspectionHours);
    expect(events.find((e) => e.type === 'inspection')).toMatchObject({ forced: true, minute: v.leave });
    expect(s.flags.inspector).toBeNull();
    // The tutorial's zoo isn't inspected in its first year.
    const t = createWorld({ seed: SEED });
    const v0 = inspectionVisit(t, 0);
    t.clock.minute = v0.arrive - 60;
    expect(runHours(t, 6).some((e) => e.type === 'inspection')).toBe(false);
  });
});

describe('real-world holidays (PRD §13.5)', () => {
  test('a holiday season is keyed by the year it starts in, so Christmas over the new year is one season', () => {
    expect(holidaySeasonKey(new Date(2026, 11, 20))).toBe('christmas:2026');
    expect(holidaySeasonKey(new Date(2027, 0, 3))).toBe('christmas:2026');
    expect(holidaySeasonKey(new Date(2027, 11, 1))).toBe('christmas:2027');
    expect(holidaySeasonKey(new Date(2026, 9, 31))).toBe('halloween:2026');
    expect(holidaySeasonKey(new Date(2026, 10, 2))).toBe('halloween:2026');
    expect(holidaySeasonKey(new Date(2026, 5, 1))).toBeNull();
    // A holiday forced on another date (the URL's holiday=) still gets a key.
    expect(holidaySeasonKey(new Date(2026, 5, 1), 'christmas')).toBe('christmas:2025');
    expect(holidaySeasonKey(new Date(2026, 5, 1), 'halloween')).toBe('halloween:2026');
  });

  test('Halloween and Christmas follow the device’s date; Christmas runs over the new year', () => {
    expect(holidayOn({ month: 10, day: 14 })).toBeNull();
    expect(holidayOn({ month: 10, day: 15 })).toBe('halloween');
    expect(holidayOn({ month: 10, day: 31 })).toBe('halloween');
    expect(holidayOn({ month: 11, day: 2 })).toBe('halloween');
    expect(holidayOn({ month: 11, day: 3 })).toBeNull();
    expect(holidayOn({ month: 12, day: 1 })).toBe('christmas');
    expect(holidayOn({ month: 12, day: 25 })).toBe('christmas');
    expect(holidayOn({ month: 1, day: 6 })).toBe('christmas');
    expect(holidayOn({ month: 1, day: 7 })).toBeNull();
    expect(holidayOn({ month: 7, day: 1 })).toBeNull();
    expect(holidayOfDate(new Date(2026, 9, 31))).toBe('halloween');
    expect(holidayOfDate(new Date(2027, 0, 2))).toBe('christmas');
    expect(seasonalOf('halloween')).toEqual(['pumpkins', 'lantern', 'scarecrow', 'gravestones', 'spooky-tree', 'bat-arch']);
    expect(seasonalOf('christmas')).toHaveLength(6);
  });

  test('holiday decorations are sold only during their holiday, and stay in the zoo for good', () => {
    const { s } = zoo();
    const net = buildPathNetwork(map, s.plots, s.placements);
    const item = { kind: 'piece', id: 'pumpkins' };
    let spot = null;
    for (let z = 196; z < 236 && !spot; z++) for (let x = 100; x < 140 && !spot; x++) if (checkPlace(s, map, item, { x, z, rot: 0 }, net, { holiday: 'halloween' }).ok) spot = { x, z, rot: 0 };
    expect(spot).not.toBeNull();
    expect(checkPlace(s, map, item, spot, net)).toMatchObject({ ok: false, reason: 'holiday' });
    expect(checkPlace(s, map, item, spot, net, { holiday: 'christmas' })).toMatchObject({ ok: false, reason: 'holiday' });
    const before = sightsBonus(s).decorations;
    const r = placeItem(s, map, item, spot, net, { holiday: 'halloween' });
    expect(r.ok).toBe(true);
    expect(s.coins).toBe(100000 - ECONOMY.seasonal.pumpkins.price);
    // After the holiday it's still there, counts as a decoration, and saves and loads like any piece.
    expect(sightsBonus(s).decorations).toBeGreaterThan(before);
    const back = deserialize(serialize(s));
    expect(back.placements.some((p) => p.kind === 'pumpkins')).toBe(true);
    // It can be sold back like a decoration.
    expect(sellPlacement(s, map, r.placement.id).ok).toBe(true);
  });
});

describe('visitor incidents (PRD §10.3, §13.1)', () => {
  test('each one counts toward the year’s safety, and the animal keeps the cause for its details', () => {
    const { s } = zoo();
    s.clock.minute = inMonth(4, 3, 9);
    let incidents = 0;
    for (let h = 0; h < 200; h++) {
      s.crowd.inPark = 900;
      incidents += incidentsHour(s, Math.floor(s.clock.minute / 60) + h, s.clock.minute).filter((e) => e.type === 'incident').length;
    }
    expect(incidents).toBeGreaterThan(0);
    expect(progressOf(s).year.incidents).toBe(incidents);
    expect(s.animals.some((a) => a.incident)).toBe(true);
  });
});

test('catchAnimal brings an animal home and says who did it', () => {
  const { s, pen } = zoo();
  const goat = s.animals.find((a) => a.enclosure === pen.id);
  expect(catchAnimal(s, goat, 'guard', 0)).toEqual({ ok: false, reason: 'home' });
  letOut(s, goat, s.clock.minute);
  expect(catchAnimal(s, goat, 'guard', 5, 99).event).toMatchObject({ type: 'caught', by: 'guard', staff: 99, enclosure: pen.id });
});
