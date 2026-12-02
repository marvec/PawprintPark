// Joining enclosures (PRD §5, milestone 5b): two enclosures of the same biome that share a side become one and can
// be split again. The parts keep their footprints and paths; the care, the animals, the equipment and the needs are
// the joined enclosure's.

import { describe, expect, test } from 'bun:test';
import { alertsOf } from '../src/core/alerts.js';
import { createAnimal } from '../src/core/animals.js';
import { checkMove, placeItem, sellInfo } from '../src/core/build.js';
import { dailyNeed, enclosuresOf, tickHour } from '../src/core/care.js';
import { choresNear, doChore, equipmentAt } from '../src/core/chores.js';
import { enclosureAt, groundOf, headOf, isJoined, JOIN_MIN_SIDE, kitOf, openSides, partsOf, pileAt, pilesIn, sharedSide, slotsOf } from '../src/core/enclosure.js';
import { checkJoin, checkSplit, joinEnclosures, joinSide, splitEnclosure } from '../src/core/joining.js';
import { walkGrid } from '../src/core/keeper.js';
import { generateMap } from '../src/core/map.js';
import { drivers } from '../src/core/needs.js';
import { buildPathNetwork } from '../src/core/paths.js';
import { createSession } from '../src/core/session.js';
import { addEquipment, checkEquipment, upgradeCost, upgradeEnclosure } from '../src/core/shop.js';
import { tutorialSteps, tutorialTarget } from '../src/core/goals.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { NEEDS } from '../src/data/animals.js';
import { ECONOMY } from '../src/data/economy.js';

const SEED = 6;
const map = generateMap(SEED);
const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const FARM_S = { kind: 'enclosure', size: 'S', biome: 'farmyard' };

/**
 * A zoo with the sheep's enclosure (Farmyard S at x 108–114, z 222–228, facing +x) and a new Farmyard S built
 * against its north side (x 108–114, z 216–222), sharing six tiles of fence.
 */
function zoo() {
  const s = createWorld({ seed: SEED });
  s.flags.tutorial = 'done';
  s.stars = 999;
  s.coins = 100000;
  s.level = 50;
  const sheep = s.animals[0];
  const home = s.placements.find((p) => p.id === sheep.enclosure);
  const r = placeItem(s, map, FARM_S, { x: 108, z: 216, rot: 1 });
  if (!r.ok) throw new Error(`can't build the neighbour: ${r.reason}`);
  const next = r.placement;
  const far = s.placements.find((p) => p.kind === 'enclosure' && p !== home && p !== next);
  return { s, sheep, home, next, far };
}
const add = (s, species, enclosure, sex = 'female', years = 4) => createAnimal(s, { species, sex, enclosure, bornMinute: s.clock.minute - years * YEAR });

describe('which enclosures can join', () => {
  test('two footprints can share a side under the path rules, and the shared side is found', () => {
    const { s, home, next } = zoo();
    // Built against each other: both still have their paths.
    expect(buildPathNetwork(map, s.plots, s.placements).failed).toEqual([]);
    expect(sharedSide(home, next)).toEqual({ axis: 'z', at: 222, from: 108, to: 114, length: 6 });
    expect(sharedSide(next, home)).toEqual(sharedSide(home, next));
    expect(joinSide(s, home, next).length).toBe(6);
  });

  test('joining needs the same biome, a side of at least JOIN_MIN_SIDE tiles, and no house or aviary', () => {
    const { s, home, next, far } = zoo();
    expect(checkJoin(s, home.id, next.id)).toEqual({ ok: true });
    expect(checkJoin(s, home.id, far.id)).toEqual({ ok: false, reason: 'apart' });
    expect(checkJoin(s, home.id, home.id)).toEqual({ ok: false, reason: 'same' });
    expect(checkJoin(s, home.id, 9999)).toEqual({ ok: false, reason: 'unknown' });
    expect(checkJoin(s, home.id, s.placements.find((p) => p.kind === 'storehouse').id).reason).toBe('unknown');
    next.biome = 'african-savanna';
    expect(checkJoin(s, home.id, next.id).reason).toBe('biome');
    next.biome = 'aviary';
    expect(checkJoin(s, home.id, next.id).reason).toBe('house');
    next.biome = 'reptile-house';
    expect(checkJoin(s, next.id, home.id).reason).toBe('house');
    next.biome = 'farmyard';
    // A corner or a short overlap isn't enough.
    expect(sharedSide(home, { ...next, x: 114, z: 216 })).toBeNull();
    const short = { ...next, x: 108 + (6 - JOIN_MIN_SIDE) + 1 };
    expect(sharedSide(home, short).length).toBe(JOIN_MIN_SIDE - 1);
  });

  test('animals that must never share stop a join', () => {
    const { s, home, next } = zoo();
    add(s, 'lion', next.id, 'male');
    expect(checkJoin(s, home.id, next.id)).toEqual({ ok: false, reason: 'mix' });
  });
});

describe('a joined enclosure is one enclosure', () => {
  test('joining stores only the decision; the first enclosure leads and the other moves in', () => {
    const { s, home, next, sheep } = zoo();
    const goat = add(s, 'domestic-goat', next.id);
    const r = joinEnclosures(s, home.id, next.id);
    expect(r).toEqual({ ok: true, head: home.id });
    expect(next.joined).toBe(home.id);
    expect(next.care).toBeUndefined();
    expect(next.equipment).toEqual(['feeder', 'water']);
    expect(goat.enclosure).toBe(home.id);
    expect(sheep.enclosure).toBe(home.id);
    expect(headOf(s, next)).toBe(home);
    expect(partsOf(s, next)).toEqual([home, next]);
    expect(isJoined(s, home) && isJoined(s, next)).toBe(true);
    expect(enclosuresOf(s)).not.toContain(next);
    // Standing in either part is standing in the enclosure.
    expect(enclosureAt(s, 110.5, 218.5)).toBe(home);
    expect(enclosureAt(s, 110.5, 225.5)).toBe(home);
  });

  test('care merges by ground; the fence is as good as the weaker one; food and piles add up', () => {
    const { s, home, next } = zoo();
    Object.assign(home.care, { cleanliness: 20, water: 0, waterQuality: 40, fence: 45, poop: [1, 2, 3], nextPile: 4, feeder: { hay: 2 }, fedAt: 500 });
    Object.assign(next.care, { cleanliness: 100, water: 100, waterQuality: 100, fence: 90, broken: false, poop: [1, 2], nextPile: 3, feeder: { hay: 3, pellets: 1 }, fedAt: 400 });
    joinEnclosures(s, home.id, next.id);
    const c = home.care;
    expect(c.cleanliness).toBe(60);
    expect(c.water).toBe(50);
    expect(c.waterQuality).toBe(70);
    expect(c.fence).toBe(45);
    expect(c.feeder).toEqual({ hay: 5, pellets: 1 });
    expect(c.fedAt).toBe(400);
    expect(c.poop).toEqual([1, 2, 3, 4, 5]);
    expect(c.nextPile).toBe(6);
  });

  test('the bigger enclosure sets the habitat level, and a name carries over', () => {
    const { s, home, next } = zoo();
    home.upgrade = 0;
    next.upgrade = 2;
    next.name = 'Goat hill';
    joinEnclosures(s, home.id, next.id);
    // Equal ground: the leading enclosure's level.
    expect(home.upgrade).toBe(0);
    expect(home.name).toBe('Goat hill');
  });

  test('needs see the whole ground: space doubles, and equipment in either part counts', () => {
    const { s, home, next, sheep } = zoo();
    // Eight sheep need more than one S has (36 tiles).
    for (let i = 0; i < 7; i++) add(s, 'domestic-sheep', home.id);
    const before = drivers(s, sheep, s.clock.minute).find((d) => d.id === 'space');
    expect(before.score).toBeLessThan(100);
    next.equipment.push('toy');
    joinEnclosures(s, home.id, next.id);
    expect(groundOf(s, home)).toBe(72);
    const after = drivers(s, sheep, s.clock.minute);
    expect(after.find((d) => d.id === 'space').score).toBeGreaterThan(before.score);
    expect(kitOf(s, home)).toEqual(['feeder', 'water', 'feeder', 'water', 'toy']);
    expect(alertsOf(s, s.clock.minute).every((a) => a.enclosure !== next.id)).toBe(true);
    // Every alert names the joined enclosure.
    expect(alertsOf(s, s.clock.minute).filter((a) => a.id.startsWith('small:')).length).toBe(8 * NEEDS['domestic-sheep'].space > 72 ? 1 : 0);
  });

  test('equipment places add up; new equipment goes into a part with room; the upgrade prices the whole', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    expect(slotsOf(s, home)).toBe(8);
    expect(upgradeCost(s, next)).toBe(2 * ECONOMY.enclosureCoins.S);
    for (const id of ['toy', 'shelter']) expect(addEquipment(s, next, id).ok).toBe(true);
    expect(home.equipment).toEqual(['feeder', 'water', 'toy', 'shelter']);
    expect(addEquipment(s, home, 'heater').ok).toBe(true);
    expect(next.equipment).toEqual(['feeder', 'water', 'heater']);
    addEquipment(s, home, 'cooler');
    expect(checkEquipment(s, home, 'chute').reason).toBe('full');
  });

  test('the hourly care runs once for the joined enclosure, on its shared care', () => {
    const { s, home, next } = zoo();
    for (let i = 0; i < 4; i++) add(s, 'domestic-sheep', next.id);
    joinEnclosures(s, home.id, next.id);
    const need = dailyNeed(s, home);
    expect(need.hay).toBe(5 * NEEDS['domestic-sheep'].portions);
    const before = home.care.cleanliness;
    tickHour(s, Math.floor(s.clock.minute / 60) + 1);
    expect(home.care.cleanliness).toBeLessThan(before);
    expect(next.care).toBeUndefined();
  });

  test('chores reach the feeders, water points and piles in every part', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    expect(equipmentAt(s, home, 'feeder').length).toBe(2);
    const [, other] = equipmentAt(s, home, 'feeder');
    // At the second part's feeder: the chore fills the joined enclosure's feeders.
    const at = { x: other.x + 0.8, z: other.z + 0.8 };
    const feed = choresNear(s, at, s.clock.minute).find((c) => c.kind === 'feed');
    expect(feed.enclosure).toBe(home.id);
    expect(doChore(s, feed, s.clock.minute).ok).toBe(true);
    // Piles lie in both parts and are picked up where they lie.
    const spots = home.care.poop.map((serial) => pileAt(s, home, serial).part.id);
    expect(new Set(spots)).toEqual(new Set([home.id, next.id]));
    const serial = home.care.poop.find((q) => pileAt(s, home, q).part === next);
    const pile = pileAt(s, home, serial);
    const pick = choresNear(s, { x: pile.x, z: pile.z }, s.clock.minute).find((c) => c.kind === 'poop');
    expect(pick).toMatchObject({ enclosure: home.id, serial });
    expect(pilesIn(s, next).some((q) => q.serial === serial)).toBe(true);
  });

  test('the keeper walks across: the shared fence opens, the outer fence and the corners stay', () => {
    const { s, home, next } = zoo();
    const n = map.size;
    const at = (g, x, z) => g[z * n + x];
    const before = walkGrid(map, s.plots, s.placements);
    expect(at(before, 111, 221)).toBe(0);
    expect(at(before, 111, 222)).toBe(0);
    joinEnclosures(s, home.id, next.id);
    const after = walkGrid(map, s.plots, s.placements);
    for (let x = 109; x <= 112; x++) {
      expect(at(after, x, 221)).toBe(1);
      expect(at(after, x, 222)).toBe(1);
    }
    for (const x of [108, 113]) {
      expect(at(after, x, 221)).toBe(0);
      expect(at(after, x, 222)).toBe(0);
    }
    expect(at(after, 111, 216)).toBe(0);
    expect(at(after, 111, 227)).toBe(0);
    // And the session's keeper walks from one part into the other.
    const session = createSession(s, { map });
    session.travelTo({ enclosure: home.id });
    for (let i = 0; i < 600 && session.route.length; i++) session.step(1 / 30);
    expect(session.walkTo(110.5, 218.5)).toBe(true);
    for (let i = 0; i < 600 && session.route.length; i++) session.step(1 / 30);
    expect(Math.hypot(s.keeper.x - 110.5, s.keeper.z - 218.5)).toBeLessThan(0.5);
  });

  test('the fence comes down where the parts meet, on each part’s side', () => {
    const { s, home, next } = zoo();
    expect(openSides(s, home)).toEqual([]);
    joinEnclosures(s, home.id, next.id);
    // Both face +x (rot 1), so local +x points to map -z: the sheep's enclosure opens on its right (side 1), the
    // neighbour to the north on its left (side 3).
    expect(openSides(s, home)).toEqual([{ side: 1, from: -3, to: 3 }]);
    expect(openSides(s, next)).toEqual([{ side: 3, from: -3, to: 3 }]);
  });

  test('a joined part can’t move or be sold; it has to be split first', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    expect(checkMove(s, map, next.id, { x: 150, z: 200, rot: 0 })).toEqual({ ok: false, reason: 'joined' });
    expect(checkMove(s, map, home.id, { x: home.x, z: home.z, rot: 0 })).toEqual({ ok: false, reason: 'joined' });
    expect(sellInfo(s, map, next.id)).toMatchObject({ ok: false, reason: 'joined' });
  });

  test('a third enclosure joins on, which is how enclosures grow past XL', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    const third = placeItem(s, map, FARM_S, { x: 102, z: 216, rot: 3 }).placement;
    expect(sharedSide(third, next).length).toBe(6);
    expect(checkJoin(s, third.id, home.id)).toEqual({ ok: true });
    // Joining the other way round still leads with the first enclosure picked.
    expect(joinEnclosures(s, third.id, next.id)).toEqual({ ok: true, head: third.id });
    expect(partsOf(s, home).map((p) => p.id)).toEqual([third.id, home.id, next.id]);
    expect(s.animals[0].enclosure).toBe(third.id);
    expect(groundOf(s, next)).toBe(108);
  });
});

describe('splitting', () => {
  test('puts things back: every part gets the care, its own piles and a share of the food', () => {
    const { s, home, next, sheep } = zoo();
    joinEnclosures(s, home.id, next.id);
    Object.assign(home.care, { cleanliness: 55, water: 80, waterQuality: 66, fence: 40, feeder: { hay: 7 }, fedAt: 900 });
    home.upgrade = 1;
    const inNext = home.care.poop.filter((q) => pileAt(s, home, q).part === next);
    expect(checkSplit(s, next.id)).toEqual({ ok: true });
    expect(splitEnclosure(s, next.id)).toEqual({ ok: true, parts: [home.id, next.id] });
    expect(next.joined).toBeUndefined();
    expect(isJoined(s, home)).toBe(false);
    expect(next.care).toMatchObject({ cleanliness: 55, water: 80, waterQuality: 66, fence: 40, poop: inNext, fedAt: 900 });
    expect(home.care.feeder.hay + next.care.feeder.hay).toBe(7);
    expect(next.care.feeder.hay).toBe(3);
    // The habitat level goes back to each part's own: the head's was set while joined, so only it keeps it.
    expect(home.upgrade).toBe(0);
    expect(next.upgrade).toBe(0);
    expect(next.name).toBeNull();
    expect(sheep.enclosure).toBe(home.id);
    // The piles lie where they lay.
    for (const q of inNext) expect(pilesIn(s, next).some((p) => p.serial === q)).toBe(true);
  });

  test('animals stay in the first part when they fit, and spread out by species when they don’t', () => {
    const { s, home, next } = zoo();
    const goats = [0, 1, 2, 3].map(() => add(s, 'domestic-goat', next.id));
    joinEnclosures(s, home.id, next.id);
    const sheepNeed = NEEDS['domestic-sheep'].space;
    const goatNeed = 4 * NEEDS['domestic-goat'].space;
    expect(sheepNeed + goatNeed).toBeGreaterThan(36);
    splitEnclosure(s, home.id);
    // The goats need the most room, so they go first, to the first part; the sheep gets the other.
    expect(goats.every((g) => g.enclosure === home.id)).toBe(true);
    expect(s.animals[0].enclosure).toBe(next.id);
  });

  test('refuses a split that leaves a part without a feeder and water point, or animals without room', () => {
    const { s, home, next } = zoo();
    expect(checkSplit(s, home.id)).toEqual({ ok: false, reason: 'not-joined' });
    expect(checkSplit(s, 9999)).toEqual({ ok: false, reason: 'unknown' });
    joinEnclosures(s, home.id, next.id);
    next.equipment = ['water'];
    expect(checkSplit(s, home.id)).toEqual({ ok: false, reason: 'no-feeder' });
    next.equipment = ['feeder', 'water'];
    for (let i = 0; i < 20; i++) add(s, 'domestic-sheep', home.id);
    expect(checkSplit(s, home.id)).toEqual({ ok: false, reason: 'crowded' });
  });
});

describe('habitat levels and the tutorial across a join', () => {
  test('a split gives each part its own habitat level back; levels bought while joined stay with every part', () => {
    const { s, home, next } = zoo();
    next.upgrade = 2;
    home.upgrade = 0;
    // The bigger part's level wins while joined (equal sizes: the head's).
    joinEnclosures(s, home.id, next.id);
    expect(home.upgrade).toBe(0);
    splitEnclosure(s, home.id);
    expect([home.upgrade, next.upgrade]).toEqual([0, 2]);
    expect(home.ownUpgrade).toBeUndefined();
    // Joined the other way the level is 2; splitting doesn't hand it to the part that never had it.
    joinEnclosures(s, next.id, home.id);
    expect(next.upgrade).toBe(2);
    splitEnclosure(s, next.id);
    expect([home.upgrade, next.upgrade]).toEqual([0, 2]);
    // An upgrade bought while joined is paid for every part, so each keeps it.
    joinEnclosures(s, next.id, home.id);
    expect(upgradeEnclosure(s, home).ok).toBe(true);
    splitEnclosure(s, next.id);
    expect([home.upgrade, next.upgrade]).toEqual([3, 3]);
  });

  test('a save from before parts kept their level splits to the joined level', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    home.upgrade = 1;
    delete home.ownUpgrade;
    delete next.ownUpgrade;
    const back = deserialize(serialize(s));
    expect(splitEnclosure(back, home.id).ok).toBe(true);
    expect(back.placements.filter((p) => p.id === home.id || p.id === next.id).map((p) => p.upgrade)).toEqual([1, 1]);
  });

  test('the tutorial follows its pen when it is joined into another, and back to the sheep after a split', () => {
    const { s, sheep, home, next } = zoo();
    s.flags.tutorial = 'active';
    s.tutorial.done = [];
    expect(s.tutorial.enclosure).toBe(home.id);
    expect(joinEnclosures(s, next.id, home.id).ok).toBe(true);
    expect(home.care).toBeUndefined();
    expect(() => tutorialSteps(s)).not.toThrow();
    expect(tutorialTarget(s)).toEqual({ kind: 'enclosure', id: next.id });
    s.keeper.x = next.x + 3;
    s.keeper.z = next.z + 3;
    expect(tutorialSteps(s).find((x) => x.id === 'walk').done).toBe(enclosureAt(s, s.keeper.x, s.keeper.z)?.id === next.id);
    expect(splitEnclosure(s, next.id).ok).toBe(true);
    expect(s.tutorial.enclosure).toBe(sheep.enclosure);
    expect(() => tutorialSteps(s)).not.toThrow();
  });
});

describe('saves and the session', () => {
  test('a joined enclosure survives a save, and a save from before joining loads unchanged', () => {
    const { s, home, next } = zoo();
    const plain = serialize(s);
    expect(serialize(deserialize(plain))).toBe(plain);
    joinEnclosures(s, home.id, next.id);
    const text = serialize(s);
    const back = deserialize(text);
    expect(serialize(back)).toBe(text);
    const part = back.placements.find((p) => p.id === next.id);
    expect(part.joined).toBe(home.id);
    expect(part.care).toBeUndefined();
    expect(groundOf(back, part)).toBe(72);
  });

  test('a part whose head is gone stands on its own again when loaded', () => {
    const { s, home, next } = zoo();
    joinEnclosures(s, home.id, next.id);
    const data = JSON.parse(serialize(s));
    data.placements = data.placements.filter((p) => p.id !== home.id);
    const back = deserialize(JSON.stringify(data));
    const part = back.placements.find((p) => p.id === next.id);
    expect(part.joined).toBeUndefined();
    expect(part.care.cleanliness).toBe(100);
  });

  test('the session joins and splits, and the world changes with it', () => {
    const { s, home, next } = zoo();
    const session = createSession(s, { map });
    const rev = session.rev;
    expect(session.checkJoin(home.id, next.id).ok).toBe(true);
    expect(session.join(home.id, next.id).ok).toBe(true);
    expect(session.rev).toBe(rev + 1);
    expect(session.checkSplit(next.id).ok).toBe(true);
    expect(session.split(next.id).ok).toBe(true);
    expect(session.rev).toBe(rev + 2);
    expect(session.join(home.id, 9999)).toEqual({ ok: false, reason: 'unknown' });
  });
});
