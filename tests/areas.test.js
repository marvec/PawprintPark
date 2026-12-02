// Work areas (PRD §9, milestone 8b): named, coloured groups of enclosures that several people share. Editing them,
// working inside them, selling or joining an enclosure, deleting an area, guards, and saves.

import { describe, expect, test } from 'bun:test';
import { createAnimal } from '../src/core/animals.js';
import {
  AREA_COLORS, AREA_MAX, areasOf, createArea, deleteArea, findArea, renameArea, setArea, setAreaColor, setAreaEnclosures, staffInArea,
  toggleAreaEnclosure, zoneIds,
} from '../src/core/areas.js';
import { placeItem, sellPlacement } from '../src/core/build.js';
import { joinEnclosures, splitEnclosure } from '../src/core/joining.js';
import { generateMap } from '../src/core/map.js';
import { capacityOf, guardCoverage, hire, hiringList, setZone, staffHour, zoneOf } from '../src/core/staff.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';

const SEED = 6;
const map = generateMap(SEED);
const YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY;
const FARM_S = { kind: 'enclosure', size: 'S', biome: 'farmyard' };

/**
 * The sheep's pen, the goats' pen (the starting empty one, with goats) and a new empty Farmyard S built against the
 * sheep's north side (so it can join it), past the tutorial with coins and a full storehouse.
 */
function zoo() {
  const s = createWorld({ seed: SEED });
  s.flags.tutorial = 'done';
  s.level = 50;
  s.stars = 999;
  s.coins = 100000;
  s.store.level = 4;
  s.store.food.hay = 600;
  s.animals[0].illness = null;
  const [sheepPen, goatPen] = s.placements.filter((p) => p.kind === 'enclosure');
  for (let i = 0; i < 4; i++) createAnimal(s, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: goatPen.id, bornMinute: s.clock.minute - 3 * YEAR });
  for (const a of s.animals) a.breeding = false;
  const r = placeItem(s, map, FARM_S, { x: 108, z: 216, rot: 1 });
  if (!r.ok) throw new Error(`can't build the neighbour: ${r.reason}`);
  return { s, sheepPen, goatPen, next: r.placement };
}

const hireRole = (s, role, i = 0) => {
  const r = hire(s, hiringList(s).filter((x) => x.role === role)[i].id);
  expect(r.ok).toBe(true);
  return r.staff;
};

describe('editing areas', () => {
  test('an area has a name, a colour and enclosures; new areas take the next free colour', () => {
    const { s, sheepPen, goatPen } = zoo();
    const a = createArea(s, { name: '  Farm   corner ', enclosures: [sheepPen.id, sheepPen.id, 9999] });
    expect(a.ok).toBe(true);
    expect(a.area).toMatchObject({ name: 'Farm corner', color: 0, enclosures: [sheepPen.id] });
    const b = createArea(s, { name: 'Goats', enclosures: [goatPen.id] }).area;
    expect(b.color).toBe(1);
    expect(b.id).not.toBe(a.area.id);
    expect(createArea(s, { name: '   ' })).toMatchObject({ ok: false, reason: 'name' });
    expect(renameArea(s, b.id, 'The goat hill').area.name).toBe('The goat hill');
    expect(renameArea(s, b.id, '').ok).toBe(false);
    expect(renameArea(s, b.id, 'x'.repeat(40)).area.name).toHaveLength(24);
    expect(setAreaColor(s, b.id, 5).area.color).toBe(5);
    expect(setAreaColor(s, b.id, AREA_COLORS.length).ok).toBe(false);
    expect(setAreaEnclosures(s, b.id, [goatPen.id, sheepPen.id]).area.enclosures).toEqual([goatPen.id, sheepPen.id]);
    // Tapping an enclosure on the overview puts it in or takes it out.
    expect(toggleAreaEnclosure(s, b.id, sheepPen.id)).toMatchObject({ ok: true, on: false });
    expect(toggleAreaEnclosure(s, b.id, sheepPen.id)).toMatchObject({ ok: true, on: true });
    expect(toggleAreaEnclosure(s, b.id, 9999).ok).toBe(false);
    // An enclosure may be in more than one area.
    expect(findArea(s, a.area.id).enclosures).toContain(sheepPen.id);
  });

  test('there are as many areas as colours at most', () => {
    const { s } = zoo();
    for (let i = 0; i < AREA_MAX; i++) expect(createArea(s, { name: `Area ${i + 1}` }).ok).toBe(true);
    expect(createArea(s, { name: 'One more' })).toMatchObject({ ok: false, reason: 'full' });
    expect(new Set(areasOf(s).map((a) => a.color)).size).toBe(AREA_MAX);
  });
});

describe('working in an area', () => {
  test('several people share an area and work only inside it', () => {
    const { s, sheepPen, goatPen } = zoo();
    const area = createArea(s, { name: 'Goats', enclosures: [goatPen.id] }).area;
    const a = hireRole(s, 'caretaker', 0);
    const b = hireRole(s, 'caretaker', 1);
    for (const m of [a, b]) expect(setArea(s, m.id, area.id)).toEqual({ ok: true, area: area.id });
    expect(staffInArea(s, area.id).map((m) => m.id)).toEqual([a.id, b.id]);
    for (const m of [a, b]) expect(zoneOf(s, m).map((p) => p.id)).toEqual([goatPen.id]);
    sheepPen.care.water = 0;
    goatPen.care.water = 0;
    staffHour(s, 24 * 30 + 9);
    expect(goatPen.care.water).toBe(100);
    expect(sheepPen.care.water).toBe(0);
    // Editing the area moves everyone in it at once.
    toggleAreaEnclosure(s, area.id, sheepPen.id);
    staffHour(s, 24 * 30 + 10);
    expect(sheepPen.care.water).toBe(100);
  });

  test('an area, picked enclosures and the whole zoo exclude each other; an empty area works like the whole zoo', () => {
    const { s, goatPen } = zoo();
    const area = createArea(s, { name: 'Empty for now' }).area;
    const m = hireRole(s, 'caretaker');
    setZone(s, m.id, [goatPen.id]);
    setArea(s, m.id, area.id);
    expect(m.zone).toBeNull();
    expect(zoneIds(s, m)).toBeNull();
    expect(zoneOf(s, m).length).toBe(s.placements.filter((p) => p.kind === 'enclosure').length);
    setZone(s, m.id, [goatPen.id]);
    expect(m.area).toBeNull();
    expect(zoneIds(s, m)).toEqual([goatPen.id]);
    expect(setArea(s, m.id, 4242)).toMatchObject({ ok: false, reason: 'unknown' });
    expect(setArea(s, m.id, null)).toEqual({ ok: true, area: null });
    expect(zoneIds(s, m)).toBeNull();
  });

  test('deleting an area sends the people in it back to the whole zoo', () => {
    const { s, goatPen } = zoo();
    const area = createArea(s, { name: 'Goats', enclosures: [goatPen.id] }).area;
    const other = createArea(s, { name: 'Other', enclosures: [goatPen.id] }).area;
    const a = hireRole(s, 'caretaker');
    const b = hireRole(s, 'janitor');
    setArea(s, a.id, area.id);
    setArea(s, b.id, other.id);
    expect(deleteArea(s, area.id)).toEqual({ ok: true, moved: [a.id] });
    expect(a.area).toBeNull();
    expect(zoneIds(s, a)).toBeNull();
    expect(b.area).toBe(other.id);
    expect(areasOf(s).map((x) => x.id)).toEqual([other.id]);
    expect(deleteArea(s, area.id).ok).toBe(false);
  });

  test('guards cover an area like any zone: nearest its first enclosure, as many as their capacity', () => {
    const { s, sheepPen, goatPen } = zoo();
    const g = hireRole(s, 'guard');
    const area = createArea(s, { name: 'Goats', enclosures: [goatPen.id] }).area;
    setArea(s, g.id, area.id);
    expect([...guardCoverage(s, 10)]).toEqual([goatPen.id]);
    setAreaEnclosures(s, area.id, [goatPen.id, sheepPen.id]);
    expect(guardCoverage(s, 10).size).toBe(Math.min(2, capacityOf(g)));
    expect(guardCoverage(s, 22).size).toBe(0);
  });
});

describe('enclosures that go', () => {
  test('a sold enclosure leaves every area and everyone’s picked enclosures', () => {
    const { s, goatPen, next } = zoo();
    const area = createArea(s, { name: 'North', enclosures: [next.id, goatPen.id] }).area;
    const solo = createArea(s, { name: 'Just the new one', enclosures: [next.id] }).area;
    const m = hireRole(s, 'caretaker');
    setZone(s, m.id, [next.id]);
    expect(sellPlacement(s, map, next.id).ok).toBe(true);
    expect(findArea(s, area.id).enclosures).toEqual([goatPen.id]);
    // The area stays, empty, until it's deleted or gets enclosures again.
    expect(findArea(s, solo.id).enclosures).toEqual([]);
    expect(m.zone).toBeNull();
  });

  test('an enclosure joined into another is replaced by the joined enclosure in its areas and zones, never twice', () => {
    const { s, sheepPen, next } = zoo();
    const both = createArea(s, { name: 'Both', enclosures: [sheepPen.id, next.id] }).area;
    const north = createArea(s, { name: 'North', enclosures: [next.id] }).area;
    const m = hireRole(s, 'caretaker');
    setZone(s, m.id, [next.id]);
    expect(joinEnclosures(s, sheepPen.id, next.id).ok).toBe(true);
    expect(findArea(s, both.id).enclosures).toEqual([sheepPen.id]);
    expect(findArea(s, north.id).enclosures).toEqual([sheepPen.id]);
    expect(m.zone).toEqual([sheepPen.id]);
    // A joined enclosure's part counts as the whole enclosure.
    expect(toggleAreaEnclosure(s, north.id, next.id)).toMatchObject({ ok: true, on: false });
    expect(toggleAreaEnclosure(s, north.id, next.id)).toMatchObject({ ok: true, on: true });
    expect(findArea(s, north.id).enclosures).toEqual([sheepPen.id]);
    // After a split the parts are enclosures of their own again; the area keeps the head.
    expect(splitEnclosure(s, sheepPen.id).ok).toBe(true);
    expect(findArea(s, both.id).enclosures).toEqual([sheepPen.id]);
  });
});

describe('saves', () => {
  test('only the decisions are saved: the areas and each person’s area id', () => {
    const { s, goatPen } = zoo();
    const area = createArea(s, { name: 'Goats', color: 3, enclosures: [goatPen.id] }).area;
    const m = hireRole(s, 'caretaker');
    setArea(s, m.id, area.id);
    const back = deserialize(serialize(s));
    expect(back.areas).toEqual([{ id: area.id, name: 'Goats', color: 3, enclosures: [goatPen.id] }]);
    expect(back.staff[0].area).toBe(area.id);
    expect(zoneOf(back, back.staff[0]).map((p) => p.id)).toEqual([goatPen.id]);
  });

  test('an older save loads unchanged: no areas, and everyone keeps their zone', () => {
    const { s, goatPen } = zoo();
    const a = hireRole(s, 'caretaker');
    const b = hireRole(s, 'janitor');
    setZone(s, a.id, [goatPen.id]);
    const old = JSON.parse(serialize(s));
    old.version = 4;
    delete old.areas;
    for (const m of old.staff) delete m.area;
    const back = deserialize(JSON.stringify(old));
    expect(back.areas).toEqual([]);
    expect(zoneIds(back, back.staff[0])).toEqual([goatPen.id]);
    expect(zoneIds(back, back.staff[1])).toBeNull();
    expect(back.staff.map((m) => m.id)).toEqual([a.id, b.id]);
  });

  test('a person in an area that isn’t in the save works in the whole zoo', () => {
    const { s, goatPen } = zoo();
    const area = createArea(s, { name: 'Goats', enclosures: [goatPen.id] }).area;
    const m = hireRole(s, 'caretaker');
    setArea(s, m.id, area.id);
    const data = JSON.parse(serialize(s));
    data.areas = [];
    const back = deserialize(JSON.stringify(data));
    expect(back.staff[0].area).toBeNull();
  });
});
