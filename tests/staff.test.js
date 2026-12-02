// Staff (PRD §9): the hiring list, quality, speed and wage, work zones, capacity and workload with hints, night shifts
// with staff quarters, missed wages, and staff doing the keeper's chores.

import { describe, expect, test } from 'bun:test';
import { createAnimal } from '../src/core/animals.js';
import { fallIll } from '../src/core/illness.js';
import { candidateFor } from '../src/core/build.js';
import { capacityOf, fire, guardCoverage, hire, hiringList, hiringWeek, monthlyWages, nightBeds, onShift, payday, setShift, setZone, staffHour, wageOf, workloadOf } from '../src/core/staff.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { runHours } from '../src/core/zoo.js';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { ECONOMY } from '../src/data/economy.js';

const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;

/** A zoo past its tutorial with goats in the second enclosure, a full storehouse and plenty of coins. */
function zoo(seed = 6, goats = 4) {
  const s = createWorld({ seed });
  s.flags.tutorial = 'done';
  s.level = 20;
  s.coins = 100000;
  s.store.level = 4;
  s.store.food.hay = 600;
  s.animals[0].illness = null;
  const [sheepPen, empty] = s.placements.filter((p) => p.kind === 'enclosure');
  for (let i = 0; i < goats; i++) createAnimal(s, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: empty.id, bornMinute: s.clock.minute - 3 * YEAR });
  for (const a of s.animals) a.breeding = false;
  return { s, sheepPen, goatPen: empty };
}

const hireRole = (s, role, pick = (list) => list[0]) => {
  const c = pick(hiringList(s).filter((x) => x.role === role));
  const r = hire(s, c.id);
  expect(r.ok).toBe(true);
  return r.staff;
};

describe('hiring (PRD §9)', () => {
  test('the list has candidates for every role, the same all week, and a new list the next week', () => {
    const { s } = zoo();
    const a = hiringList(s);
    expect(new Set(a.map((c) => c.role))).toEqual(new Set(['caretaker', 'janitor', 'guard', 'vet']));
    expect(a).toHaveLength(4 * ECONOMY.hiringPerRole);
    expect(hiringList(s, s.clock.minute + 2 * MINUTES_PER_DAY)).toEqual(a);
    const next = hiringList(s, s.clock.minute + ECONOMY.hiringDays * MINUTES_PER_DAY);
    expect(hiringWeek(s.clock.minute + ECONOMY.hiringDays * MINUTES_PER_DAY)).toBe(hiringWeek(s.clock.minute) + 1);
    expect(next.map((c) => c.name)).not.toEqual(a.map((c) => c.name));
    for (const c of a) {
      expect(c.quality).toBeGreaterThanOrEqual(1);
      expect(c.quality).toBeLessThanOrEqual(5);
      expect(c.speed).toBeGreaterThanOrEqual(ECONOMY.staffSpeed[0]);
      expect(c.speed).toBeLessThanOrEqual(ECONOMY.staffSpeed[1]);
    }
  });

  test('better and faster staff cost more, within each role’s wage band', () => {
    for (const role of ['caretaker', 'janitor', 'guard', 'vet']) {
      const [lo, hi] = ECONOMY.staffRoles[role].wage;
      expect(wageOf(role, 5, 1)).toBeGreaterThan(wageOf(role, 1, 1));
      expect(wageOf(role, 3, 1.2)).toBeGreaterThan(wageOf(role, 3, 0.85));
      expect(wageOf(role, 1, ECONOMY.staffSpeed[0])).toBeGreaterThanOrEqual(lo * 0.9 - 5);
      expect(wageOf(role, 5, ECONOMY.staffSpeed[1])).toBeLessThanOrEqual(hi * 1.1 + 5);
    }
  });

  test('a hired candidate leaves the list; roles unlock by level', () => {
    const { s } = zoo();
    const m = hireRole(s, 'caretaker');
    expect(hiringList(s).some((c) => c.name === m.name && c.role === 'caretaker' && c.seed === m.seed)).toBe(false);
    expect(s.staff).toHaveLength(1);
    s.level = 1;
    const vet = hiringList(s).find((c) => c.role === 'vet');
    expect(hire(s, vet.id)).toMatchObject({ ok: false, reason: 'level', level: ECONOMY.staffUnlock.vet });
    expect(fire(s, m.id).ok).toBe(true);
    expect(s.staff).toHaveLength(0);
  });

  test('staff survive a save', () => {
    const { s } = zoo();
    const m = hireRole(s, 'guard');
    const back = deserialize(serialize(s));
    expect(back.staff).toEqual(s.staff);
    expect(back.staff[0].name).toBe(m.name);
  });
});

describe('capacity, zones and shifts', () => {
  test('capacity is quality × speed: work points for caretakers and janitors, enclosures for guards, animals for vets', () => {
    const base = { quality: 1, speed: 1, unpaid: 0 };
    expect(capacityOf({ ...base, role: 'caretaker' })).toBe(30);
    expect(capacityOf({ ...base, role: 'caretaker', quality: 5 })).toBe(70);
    expect(capacityOf({ ...base, role: 'caretaker', quality: 5, speed: 1.2 })).toBeCloseTo(84);
    expect(capacityOf({ ...base, role: 'guard', quality: 5 })).toBe(7);
    expect(capacityOf({ ...base, role: 'vet', quality: 3 })).toBe(40);
    expect(capacityOf({ ...base, role: 'caretaker', unpaid: 1 })).toBeCloseTo(30 * ECONOMY.unpaidMorale);
  });

  test('a zone is chosen enclosures or the whole zoo; a caretaker works only inside it', () => {
    const { s, sheepPen, goatPen } = zoo();
    const m = hireRole(s, 'caretaker');
    expect(setZone(s, m.id, [goatPen.id, 9999]).zone).toEqual([goatPen.id]);
    sheepPen.care.water = 0;
    goatPen.care.water = 0;
    staffHour(s, 24 * 30 + 9);
    expect(goatPen.care.water).toBe(100);
    expect(sheepPen.care.water).toBe(0);
    expect(setZone(s, m.id, null).zone).toBeNull();
    staffHour(s, 24 * 30 + 10);
    expect(sheepPen.care.water).toBe(100);
  });

  test('night shifts need staff quarters, with a bed each', () => {
    const { s } = zoo();
    const m = hireRole(s, 'caretaker');
    expect(setShift(s, m.id, true)).toMatchObject({ ok: false, reason: 'quarters' });
    s.placements.push({ ...candidateFor({ kind: 'piece', id: 'quarters' }, { x: 5, z: 5, rot: 0 }), id: 900 });
    expect(nightBeds(s)).toBe(ECONOMY.quartersBeds);
    expect(setShift(s, m.id, true).ok).toBe(true);
    expect(onShift(m, 2)).toBe(true);
    expect(onShift(m, 12)).toBe(false);
    for (let i = 1; i < ECONOMY.quartersBeds; i++) expect(setShift(s, hireRole(s, ['caretaker', 'janitor', 'guard', 'vet'][i % 4], (l) => l.at(-1) ?? l[0]).id, true).ok).toBe(true);
    const extra = s.staff.find((x) => !x.night) ?? hireRole(s, 'janitor', (l) => l[0]);
    expect(setShift(s, extra.id, true)).toMatchObject({ ok: false, reason: 'beds' });
  });

  test('guards cover enclosures nearest their post, as many as their capacity', () => {
    const { s, goatPen } = zoo();
    expect(guardCoverage(s, 10).size).toBe(0);
    const g = hireRole(s, 'guard');
    expect(guardCoverage(s, 10).size).toBe(Math.min(2, capacityOf(g)));
    expect(guardCoverage(s, 22).size).toBe(0);
    setZone(s, g.id, [goatPen.id]);
    expect([...guardCoverage(s, 10)]).toEqual([goatPen.id]);
  });
});

describe('staff work through the keeper’s chores', () => {
  test('caretakers keep a zoo fed, watered and clean without the keeper', () => {
    const { s, goatPen } = zoo(6, 6);
    hireRole(s, 'caretaker');
    hireRole(s, 'caretaker');
    // A janitor keeps the fences whole: an animal out through a broken one finds nothing to eat (PRD §13.2).
    hireRole(s, 'janitor');
    const events = runHours(s, 24 * 21);
    expect(events.filter((e) => e.type === 'died')).toEqual([]);
    for (const a of s.animals) {
      expect(a.stats.food).toBeGreaterThan(30);
      expect(a.stats.water).toBeGreaterThan(30);
    }
    expect(goatPen.care.cleanliness).toBeGreaterThan(50);
    expect(s.work.last.caretaker).toBeGreaterThan(0);
    // No XP for staff work (PRD §12.1).
    expect(events.some((e) => e.type === 'xp' && e.why === 'chore')).toBe(false);
  });

  test('without staff the same zoo goes hungry: uncovered work is left for the keeper and shows as alerts', async () => {
    const { s } = zoo(6, 6);
    runHours(s, 24 * 3);
    const { alertsOf } = await import('../src/core/alerts.js');
    expect(alertsOf(s, s.clock.minute).some((a) => a.kind === 'hunger' || a.kind === 'thirst')).toBe(true);
  });

  test('janitors repair fences and pick up litter; vets treat the sick without a call-out fee', () => {
    const { s, goatPen } = zoo();
    hireRole(s, 'janitor');
    hireRole(s, 'vet');
    goatPen.care.broken = true;
    goatPen.care.fence = 0;
    s.crowd.litter = 40;
    const goat = s.animals.find((a) => a.enclosure === goatPen.id);
    fallIll(goat, 'infection', s.clock.minute, 'serious');
    const coins = s.coins;
    const events = runHours(s, 24 * 4);
    expect(goatPen.care.broken).toBe(false);
    expect(s.crowd.litter).toBeLessThan(40);
    expect(events.some((e) => e.type === 'vet' && e.animal === goat.id && e.by != null)).toBe(true);
    expect(s.ledger.month.expenses.vet ?? 0).toBe(0);
    expect(coins).toBeGreaterThan(0);
  });
});

describe('workload against capacity (PRD §9, §11.8)', () => {
  test('more animals mean more work; the hint says how many more to hire', () => {
    const small = zoo(6, 2).s;
    const big = zoo(6, 14).s;
    const w = (s, role) => workloadOf(s).find((x) => x.role === role);
    expect(w(big, 'caretaker').work).toBeGreaterThan(w(small, 'caretaker').work);
    expect(w(big, 'vet').work).toBe(big.animals.length);
    // Nobody hired: the load is unknown and the hint asks for one.
    expect(w(big, 'caretaker')).toMatchObject({ capacity: 0, load: null, hire: 1 });
    hireRole(big, 'caretaker', (l) => l.reduce((a, b) => (a.quality < b.quality ? a : b)));
    const one = w(big, 'caretaker');
    expect(one.load).toBeCloseTo(one.work / one.capacity);
    // A caretaker covers 30–70 points a day; a zoo of 15 goats and a sheep is well within one.
    expect(one.hire).toBe(0);
  });

  test('a workload above capacity raises an alert with the hint', async () => {
    const { s } = zoo(6, 14);
    const m = hireRole(s, 'caretaker');
    m.quality = 1;
    m.speed = 0.3;
    const { alertsOf } = await import('../src/core/alerts.js');
    const al = alertsOf(s, s.clock.minute).find((a) => a.id === 'workload:caretaker');
    expect(al).toMatchObject({ key: 'alert.workloadHire', params: { role: 'caretaker', count: 1 } });
    expect(al.params.percent).toBeGreaterThan(100);
  });
});

describe('wages and missed paydays (PRD §9, §11.4)', () => {
  test('wages are paid on the first of the month, a part month for someone new', () => {
    const { s } = zoo();
    const month = DAYS_PER_MONTH * MINUTES_PER_DAY;
    const nextMonth = Math.ceil((s.clock.minute + 1) / month) * month;
    const m = hireRole(s, 'caretaker');
    const coins = s.coins;
    const events = payday(s, nextMonth);
    expect(events).toEqual([]);
    const part = Math.round(m.wage * ((nextMonth - m.hired) / month));
    expect(coins - s.coins).toBe(part);
    expect(s.ledger.month.expenses.wages).toBe(part);
    expect(monthlyWages(s)).toBe(m.wage);
  });

  test('someone let go is paid for the days since the last payday, never past the coins there are', () => {
    const { s } = zoo();
    const month = DAYS_PER_MONTH * MINUTES_PER_DAY;
    const m = hireRole(s, 'caretaker');
    m.hired -= 3 * month;
    const start = Math.floor(s.clock.minute / month) * month;
    const minute = start + 3 * MINUTES_PER_DAY;
    const coins = s.coins;
    const due = Math.round(m.wage * (3 / DAYS_PER_MONTH));
    expect(fire(s, m.id, minute)).toMatchObject({ ok: true, paid: due });
    expect(coins - s.coins).toBe(due);
    expect(s.ledger.month.expenses.wages).toBe(due);
    // Short of coins: what there is, and no debt.
    const n = hireRole(s, 'janitor');
    n.hired = start;
    s.coins = 5;
    expect(fire(s, n.id, minute)).toMatchObject({ ok: true, paid: 5 });
    expect(s.coins).toBe(0);
  });

  test('a missed payday makes staff unpaid (they work less, and an alert warns); a second one and they quit', async () => {
    const { s } = zoo();
    const m = hireRole(s, 'caretaker');
    m.hired -= 30 * MINUTES_PER_DAY;
    s.coins = 10;
    const full = capacityOf(m);
    expect(payday(s, s.clock.minute)).toEqual([{ type: 'unpaid', staff: [m.id], count: 1 }]);
    expect(m.unpaid).toBe(1);
    expect(capacityOf(m)).toBeCloseTo(full * ECONOMY.unpaidMorale);
    const { alertsOf } = await import('../src/core/alerts.js');
    expect(alertsOf(s, s.clock.minute).some((a) => a.id === 'unpaid' && a.level === 'critical')).toBe(true);
    // Paid next time: back to normal.
    s.coins = 10000;
    payday(s, s.clock.minute);
    expect(m.unpaid).toBe(0);
    s.coins = 10;
    payday(s, s.clock.minute);
    expect(payday(s, s.clock.minute)).toEqual([{ type: 'quit', names: [m.name], count: 1 }]);
    expect(s.staff).toHaveLength(0);
  });

  test('payday runs with the month in the clock work, and nobody is paid twice', () => {
    const { s } = zoo();
    const m = hireRole(s, 'caretaker');
    m.hired -= 30 * MINUTES_PER_DAY;
    const coins = s.coins;
    runHours(s, 24 * DAYS_PER_MONTH);
    const months = s.ledger.months.length;
    const wages = (s.ledger.month.expenses.wages ?? 0) + s.ledger.months.reduce((t, b) => t + (b.expenses.wages ?? 0), 0);
    expect(months).toBeGreaterThan(0);
    expect(wages).toBe(m.wage);
    expect(coins).toBeGreaterThan(s.coins - 1e9);
  });
});
