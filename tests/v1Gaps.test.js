// What the v1 audit found missing (milestone 12): janitors' equipment repairs and bins, guards preventing vandalism
// (PRD §9), the visitors driver (§6.2), traits in the appeal and where an animal hangs out (§6.8), neglect lowering
// the fair fee (§11.2), landmark and Zoopedia achievements (§11.9, §12.3), better staff with levels (§12.1), and the
// walking visitors on phones (§10.1).

import { describe, expect, test } from 'bun:test';
import { alertsOf } from '../src/core/alerts.js';
import { createAnimal } from '../src/core/animals.js';
import { hangoutOf } from '../src/core/behaviour.js';
import { placeItem } from '../src/core/build.js';
import { tickDay } from '../src/core/care.js';
import { choresNear, doChore } from '../src/core/chores.js';
import { appealOf, fairFee, feeNeglect, traitAppeal } from '../src/core/economy.js';
import { frameOf, gateTile, newCare, wearsKit } from '../src/core/enclosure.js';
import { achievementCount, achievementsOf, checkAchievements } from '../src/core/goals.js';
import { generateMap } from '../src/core/map.js';
import { drivers, visitorsDriver } from '../src/core/needs.js';
import { buildPathNetwork, doorTile } from '../src/core/paths.js';
import { unlocksAt } from '../src/core/progression.js';
import { bestQuality, hire, hiringList, staffHour, workloadOf } from '../src/core/staff.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { crowdHour, crowdOf, vandalChance, vandalismHour } from '../src/core/visitors.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { CARE, NEEDS } from '../src/data/animals.js';
import { ECONOMY } from '../src/data/economy.js';
import { QUALITY, visitorCapFor } from '../src/data/quality.js';

const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const map = generateMap(6);

/** A zoo past its tutorial, with four goats and a toy in the second enclosure. */
function zoo() {
  const s = createWorld({ seed: 6 });
  s.flags.tutorial = 'done';
  s.level = 50;
  s.coins = 2_000_000;
  s.animals[0].illness = null;
  const pen = s.placements.filter((p) => p.kind === 'enclosure')[1];
  for (let i = 0; i < 4; i++) createAnimal(s, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: s.clock.minute - 3 * YEAR });
  for (const a of s.animals) {
    a.breeding = false;
    a.traits = [];
  }
  pen.equipment.push('toy');
  return { s, pen, goat: s.animals.find((a) => a.enclosure === pen.id) };
}

/** Places a piece at the first spot that fits near the start area. */
function build(s, id) {
  const net = buildPathNetwork(map, s.plots, s.placements);
  for (let r = 0; r < 40; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const rot of [0, 1, 2, 3]) {
          const res = placeItem(s, map, { kind: 'piece', id }, { x: 112 + dx, z: 222 + dz, rot }, net);
          if (res.ok) return res.placement;
        }
      }
    }
  }
  throw new Error(`no room for ${id}`);
}

/** A day-shift hour (10:00) on a later day. */
const dayHour = (s, days = 1) => (Math.floor(s.clock.minute / MINUTES_PER_DAY) + days) * 24 + 10;

describe('equipment wears and janitors repair it (PRD §9)', () => {
  test('a new enclosure’s equipment is new, and older saves load with it new', () => {
    expect(newCare().kit).toBe(100);
    const { s, pen } = zoo();
    const data = JSON.parse(serialize(s));
    for (const p of data.placements) if (p.care) delete p.care.kit;
    const back = deserialize(JSON.stringify(data));
    expect(back.placements.find((p) => p.id === pen.id).care.kit).toBe(100);
  });

  test('it wears daily with animals using it; only beyond the feeder and water point', () => {
    const { s, pen } = zoo();
    const sheepPen = s.placements.find((p) => p.id === s.animals[0].enclosure);
    expect(wearsKit(s, pen)).toBe(true);
    expect(wearsKit(s, sheepPen)).toBe(false);
    tickDay(s, Math.floor(s.clock.minute / MINUTES_PER_DAY) + 1);
    expect(pen.care.kit).toBeCloseTo(100 - CARE.kitWearPerDay - CARE.kitWearPerSize * 4 * NEEDS['domestic-goat'].size, 5);
    expect(sheepPen.care.kit).toBe(100);
  });

  test('worn equipment gives less enrichment, broken none, and the alert and the panel say so', () => {
    const { s, pen, goat } = zoo();
    // Everything a goat enjoys, so nothing is missing.
    for (const e of NEEDS['domestic-goat'].enrichment) if (!pen.equipment.includes(e)) pen.equipment.push(e);
    const enrich = () => drivers(s, goat, s.clock.minute).find((d) => d.id === 'enrichment');
    const fresh = enrich().score;
    pen.care.kit = 25;
    const worn = enrich();
    expect(worn.score).toBeLessThan(fresh);
    expect(worn.note).toBe('driver.enrichment.worn');
    expect(alertsOf(s, s.clock.minute).find((a) => a.id === `kit:${pen.id}`)).toMatchObject({ kind: 'fence', level: 'warn', key: 'alert.kitWearing' });
    pen.care.kit = 0;
    const broken = enrich();
    expect(broken.score).toBeLessThan(worn.score);
    expect(broken.note).toBe('driver.enrichment.broken');
    expect(alertsOf(s, s.clock.minute).find((a) => a.id === `kit:${pen.id}`)).toMatchObject({ level: 'critical', key: 'alert.kitBroken' });
    // Broken is as good as none.
    pen.equipment = pen.equipment.filter((e) => !NEEDS['domestic-goat'].enrichment.includes(e));
    expect(enrich().score).toBe(broken.score);
  });

  test('the keeper fixes it from inside the enclosure', () => {
    const { s, pen } = zoo();
    pen.care.kit = 30;
    const f = frameOf(pen);
    const near = choresNear(s, { x: f.cx, z: f.cz }, s.clock.minute).find((c) => c.kind === 'fix');
    expect(near).toMatchObject({ enclosure: pen.id, ok: true });
    const g = gateTile(pen);
    expect(choresNear(s, { x: g.x + 0.5, z: g.z + 8 }, s.clock.minute).some((c) => c.kind === 'fix')).toBe(false);
    expect(doChore(s, near, s.clock.minute)).toMatchObject({ ok: true, xp: 2 });
    expect(pen.care.kit).toBe(100);
  });

  test('janitors repair it after the fences, and it counts in their workload', () => {
    const { s, pen } = zoo();
    const before = workloadOf(s, 0).find((w) => w.role === 'janitor').work;
    pen.equipment = pen.equipment.filter((e) => e !== 'toy');
    expect(workloadOf(s, 0).find((w) => w.role === 'janitor').work).toBeLessThan(before);
    pen.equipment.push('toy');
    hire(s, hiringList(s).find((c) => c.role === 'janitor').id);
    pen.care.kit = 30;
    staffHour(s, dayHour(s));
    expect(pen.care.kit).toBe(100);
    expect(s.staff[0].task.kind).toBe('fix');
  });
});

describe('bins fill and get emptied (PRD §9)', () => {
  test('bins catch litter until they’re full; full bins catch nothing more', () => {
    const { s } = zoo();
    build(s, 'bin');
    const c = crowdOf(s);
    const hour = dayHour(s);
    s.clock.minute = hour * 60;
    crowdHour(s, hour, 20);
    expect(c.bins).toBeGreaterThan(0);
    const litter = c.litter;
    c.bins = ECONOMY.binHolds;
    crowdHour(s, hour + 1, 20);
    expect(c.bins).toBe(ECONOMY.binHolds);
    expect(c.litter - litter).toBeCloseTo(20 * ECONOMY.litterPerVisitor, 5);
  });

  test('janitors empty them; without janitors the keeper’s litter chore at a bin does', () => {
    const { s } = zoo();
    const bin = build(s, 'bin');
    const c = crowdOf(s);
    c.bins = ECONOMY.binHolds;
    expect(workloadOf(s, 200).find((w) => w.role === 'janitor').work).toBeGreaterThan(0);
    // The keeper at the bin.
    const door = doorTile(bin);
    const at = { x: door.x + 0.5, z: door.z + 0.5 };
    const chore = choresNear(s, at, s.clock.minute).find((x) => x.kind === 'litter');
    expect(chore).toMatchObject({ enclosure: bin.id, ok: true });
    expect(doChore(s, chore, s.clock.minute).ok).toBe(true);
    expect(c.bins).toBe(0);
    // A janitor.
    c.bins = ECONOMY.binHolds;
    hire(s, hiringList(s).find((x) => x.role === 'janitor').id);
    staffHour(s, dayHour(s));
    expect(c.bins).toBe(0);
  });
});

describe('vandalism and guards (PRD §9)', () => {
  test('the chance grows with the crowd and drops where a guard covers', () => {
    expect(vandalChance(0, false)).toBe(0);
    expect(vandalChance(200, false)).toBeGreaterThan(vandalChance(50, false));
    expect(vandalChance(200, true)).toBeCloseTo(vandalChance(200, false) * (1 - ECONOMY.guardCut));
    expect(vandalChance(1e6, false)).toBe(ECONOMY.vandalCap);
  });

  test('over a busy season it damages fences and equipment, far less with guards, and an alert says so', () => {
    const count = (guards) => {
      const { s } = zoo();
      for (let i = 0; i < guards; i++) hire(s, hiringList(s).filter((c) => c.role === 'guard')[i].id);
      const events = [];
      const day0 = Math.ceil(s.clock.minute / MINUTES_PER_DAY);
      for (let d = day0; d < day0 + 120; d++) {
        for (let h = 9; h < 18; h++) {
          crowdOf(s).inPark = 400;
          events.push(...vandalismHour(s, d * 24 + h, (d * 24 + h) * 60));
        }
      }
      return { s, events };
    };
    const open = count(0);
    const guarded = count(2);
    expect(open.events.length).toBeGreaterThan(5);
    expect(guarded.events.length).toBeLessThan(open.events.length / 2);
    expect(new Set(open.events.map((e) => e.what))).toEqual(new Set(['fence', 'kit']));
    // Deterministic.
    expect(count(0).events).toEqual(open.events);
    const { s, pen } = zoo();
    pen.care.vandal = s.clock.minute;
    expect(alertsOf(s, s.clock.minute).some((a) => a.key === 'alert.vandalism' && a.enclosure === pen.id)).toBe(true);
  });
});

describe('the visitors driver (PRD §6.2)', () => {
  test('calm with nobody in; crowding hurts, shy animals more, curious and social ones less', () => {
    const { s } = zoo();
    expect(visitorsDriver(s, [])).toEqual({ id: 'visitors', score: CARE.visitorsCalm });
    expect(visitorsDriver(s, ['shy']).score).toBe(CARE.visitorsCalm);
    // Two enclosures with animals: a comfortable crowd, then three times that.
    s.crowd.inPark = CARE.visitorsComfort * 2;
    expect(visitorsDriver(s, []).score).toBe(CARE.visitorsCalm);
    expect(visitorsDriver(s, ['shy'])).toMatchObject({ score: CARE.visitorsCalm - CARE.visitorsShy, note: 'driver.visitors.shy' });
    s.crowd.inPark = CARE.visitorsComfort * 6;
    const plain = visitorsDriver(s, []);
    const shy = visitorsDriver(s, ['shy']);
    const curious = visitorsDriver(s, ['curious']);
    expect(plain).toMatchObject({ note: 'driver.visitors.crowded' });
    expect(plain.score).toBeLessThan(CARE.visitorsCalm);
    expect(shy.score).toBeLessThan(plain.score);
    expect(curious.score).toBeGreaterThan(plain.score);
    expect(visitorsDriver(s, ['social']).score).toBe(curious.score);
  });
});

describe('traits (PRD §6.8)', () => {
  test('playful and curious animals appeal more to visitors, shy ones less', () => {
    const { s, goat } = zoo();
    expect(traitAppeal({ traits: [] })).toBe(1);
    expect(traitAppeal({ traits: ['playful'] })).toBeGreaterThan(1);
    expect(traitAppeal({ traits: ['shy'] })).toBeLessThan(1);
    const base = appealOf(s);
    s.animals[0].traits = ['playful', 'curious'];
    expect(appealOf(s)).toBeGreaterThan(base);
    s.animals[0].traits = ['shy'];
    expect(appealOf(s)).toBeLessThan(base);
    expect(goat).toBeDefined();
  });

  test('where an animal hangs out: shy at the back, curious and social at the front', () => {
    expect(hangoutOf({ traits: ['shy'] })).toBe('back');
    expect(hangoutOf({ traits: ['shy', 'curious'] })).toBe('back');
    expect(hangoutOf({ traits: ['curious'] })).toBe('front');
    expect(hangoutOf({ traits: ['social', 'lazy'] })).toBe('front');
    expect(hangoutOf({ traits: ['grumpy'] })).toBe(null);
    expect(hangoutOf({})).toBe(null);
  });
});

describe('neglect lowers the fair fee (PRD §11.2)', () => {
  test('a well-kept zoo has no reasons; filth, litter, sickness, unhappiness and no stands each cut it', () => {
    const { s, pen } = zoo();
    for (const p of s.placements) if (p.care) p.care.cleanliness = 100;
    for (const a of s.animals) Object.assign(a.stats, { happiness: 90 });
    expect(feeNeglect(s)).toEqual({ factor: 1, reasons: [] });
    const fair = fairFee(s, 2500);
    pen.care.cleanliness = 0;
    s.placements.find((p) => p.id === s.animals[0].enclosure).care.cleanliness = 0;
    s.animals[1].illness = { id: 'cold', severity: 'mild' };
    s.crowd.litter = 200;
    s.crowd.dayVisitors = 200;
    const ids = feeNeglect(s).reasons.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['dirty', 'sick', 'litter', 'food', 'drinks']));
    expect(feeNeglect(s).factor).toBeLessThan(0.8);
    expect(fairFee(s, 2500)).toBeLessThan(fair);
    // Stands take food and drinks off the list; unhappy animals add theirs.
    build(s, 'hotdog');
    build(s, 'drinks');
    for (const a of s.animals) a.stats.happiness = 20;
    const after = feeNeglect(s).reasons.map((r) => r.id);
    expect(after).not.toContain('food');
    expect(after).not.toContain('drinks');
    expect(after).toContain('unhappy');
    // A small new zoo isn't expected to have stands.
    s.crowd.dayVisitors = ECONOMY.feeNeglect.standsFrom - 1;
    s.placements = s.placements.filter((p) => p.kind !== 'hotdog' && p.kind !== 'drinks');
    expect(feeNeglect(s).reasons.map((r) => r.id)).not.toContain('food');
  });
});

describe('achievements for landmarks and the Zoopedia (PRD §11.9, §12.3)', () => {
  test('landmarks built and pages at gold (owned, bred and photographed) count', () => {
    const { s } = zoo();
    const byId = (id) => ECONOMY.achievements.find((a) => a.id === id);
    expect(achievementCount(s, byId('landmark-1'))).toBe(0);
    build(s, 'clock-tower');
    expect(achievementCount(s, byId('landmark-1'))).toBe(1);
    expect(checkAchievements(s).map((e) => e.id)).toContain('landmark-1');
    expect(achievementsOf(s).find((a) => a.id === 'landmarks-5')).toMatchObject({ have: 1, count: 5, earned: null });
    const pr = s.progress;
    pr.photographed = ['domestic-goat', 'domestic-sheep'];
    pr.bred = ['domestic-goat'];
    expect(achievementCount(s, byId('gold-1'))).toBe(1);
    expect(checkAchievements(s).map((e) => e.id)).toContain('gold-1');
  });
});

describe('better staff with levels (PRD §12.1)', () => {
  test('the best quality on the hiring list rises with the level, and the level-up card lists it', () => {
    const { start, unlock } = ECONOMY.staffQuality;
    expect(bestQuality(1)).toBe(start);
    expect(bestQuality(unlock[4])).toBe(4);
    expect(bestQuality(unlock[5])).toBe(5);
    expect(unlocksAt(unlock[4])).toContainEqual({ kind: 'staffQuality', id: '4' });
    expect(unlocksAt(unlock[5])).toContainEqual({ kind: 'staffQuality', id: '5' });
    const { s } = zoo();
    const top = hiringList(s);
    s.level = 1;
    const low = hiringList(s);
    // Capped after the draw: the same people, no better than the cap.
    expect(low.map((c) => c.name)).toEqual(top.map((c) => c.name));
    expect(Math.max(...low.map((c) => c.quality))).toBeLessThanOrEqual(start);
    for (let i = 0; i < top.length; i++) expect(low[i].quality).toBe(Math.min(start, top[i].quality));
  });
});

describe('walking visitors on phones (PRD §10.1)', () => {
  test('the tier’s cap, halved on a phone', () => {
    expect(visitorCapFor('high')).toBe(QUALITY.high.visitorCap);
    expect(visitorCapFor('medium', { phone: true })).toBe(40);
    expect(visitorCapFor('high', { phone: true })).toBe(75);
    expect(visitorCapFor('low', { phone: true })).toBe(20);
    expect(visitorCapFor('nonsense')).toBe(QUALITY.medium.visitorCap);
  });
});
