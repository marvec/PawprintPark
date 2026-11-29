// Drawing a big zoo (PRD §17.1, milestone 10): choosing which animals get full models, at which resolution, which
// ones stand-ins, the overview, the staff budget and the margins that stop flicker. Pure: no scene, no WebGL.

import { describe, expect, test } from 'bun:test';
import { createAnimal } from '../src/core/animals.js';
import { animalItems, audibleOf, chooseDrawn, inFrustum, priorityOf, resolutionAt } from '../src/core/drawing.js';
import { createWorld } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { DRAW, QUALITY } from '../src/data/quality.js';

/** `n` animals in a row along x from the focus, 2 m apart. */
const row = (n, extra = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: i + 1, x: 2 * i, y: 0, z: 0, r: 1, ...extra(i) }));
/** A camera 30 m above and behind the origin, looking at it. */
const cam = (over = {}) => ({ eye: { x: 0, y: 30, z: 30 }, focus: { x: 0, z: 0 }, dist: 42, planes: null, ...over });
const modes = (r) => Object.fromEntries([...r.choices].map(([id, c]) => [id, c.mode]));

describe('the budget and the priority (PRD §17.1)', () => {
  test('full models up to the tier’s budget (about 40, 80 and 150), nearest the focus first; the rest stand-ins', () => {
    expect([QUALITY.low.animalBudget, QUALITY.medium.animalBudget, QUALITY.high.animalBudget]).toEqual([40, 80, 150]);
    // Closer than the full range: the animals sit on a ring around the focus.
    const items = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, x: Math.cos(i) * (i / 8), y: 0, z: Math.sin(i) * (i / 8), r: 1 }));
    for (const tier of ['low', 'medium', 'high']) {
      const r = chooseDrawn(items, cam(), { budget: QUALITY[tier].animalBudget, best: QUALITY[tier].bestMesh });
      expect(r.full).toBe(QUALITY[tier].animalBudget);
      expect(r.standin).toBe(200 - QUALITY[tier].animalBudget);
      // The nearest ones are the full ones.
      const full = items.filter((it) => r.choices.get(it.id).mode === 'full').map((it) => Math.hypot(it.x, it.z));
      const stand = items.filter((it) => r.choices.get(it.id).mode === 'standin').map((it) => Math.hypot(it.x, it.z));
      expect(Math.max(...full)).toBeLessThanOrEqual(Math.min(...stand));
    }
  });

  test('priority: the selected animal, then active warnings, then babies, then the nearest', () => {
    const items = row(10, (i) => ({ selected: i === 9, warning: i === 8 || i === 7, baby: i === 6 }));
    expect(items.map(priorityOf)).toEqual([3, 3, 3, 3, 3, 3, 2, 1, 1, 0]);
    const r = chooseDrawn(items, cam(), { budget: 5 });
    // The selected one, the two with warnings, the baby, and the nearest of the rest.
    expect(Object.entries(modes(r)).filter(([, m]) => m === 'full').map(([id]) => Number(id)).sort((a, b) => a - b)).toEqual([1, 7, 8, 9, 10]);
    expect(r.choices.get(10).rank).toBe(0);
    expect([r.choices.get(8).rank, r.choices.get(9).rank].sort()).toEqual([1, 2]);
    expect(r.choices.get(7).rank).toBe(3);
    expect(r.choices.get(1).rank).toBe(4);
    // The selected animal is drawn in full even beyond the full range.
    const far = [{ id: 1, x: 0, y: 0, z: -250, r: 1, selected: true }, { id: 2, x: 0, y: 0, z: -250, r: 1 }];
    expect(modes(chooseDrawn(far, cam(), { budget: 5 }))).toEqual({ 1: 'full', 2: 'standin' });
  });

  test('off screen is never drawn, however near; zoomed out to the overview nothing is (badges instead)', () => {
    // A frustum that only keeps x ≥ 0.
    const planes = [[1, 0, 0, 0]];
    expect(inFrustum(planes, 5, 0, 0, 1)).toBe(true);
    expect(inFrustum(planes, -0.5, 0, 0, 1)).toBe(true);
    expect(inFrustum(planes, -3, 0, 0, 1)).toBe(false);
    const items = [{ id: 1, x: -10, y: 0, z: 0, r: 1 }, { id: 2, x: 10, y: 0, z: 0, r: 1 }];
    expect(modes(chooseDrawn(items, cam({ planes }), { budget: 5 }))).toEqual({ 1: 'none', 2: 'full' });
    const over = chooseDrawn(items, cam({ dist: DRAW.overview }), { budget: 5 });
    expect(over.overview).toBe(true);
    expect(modes(over)).toEqual({ 1: 'none', 2: 'none' });
    // Far beyond the stand-in range: nothing.
    expect(modes(chooseDrawn([{ id: 1, x: 0, y: 0, z: -DRAW.standin - 50, r: 1 }], cam(), { budget: 5 }))).toEqual({ 1: 'none' });
  });

  test('staff follow the same rule with a smaller budget, and nothing beyond it', () => {
    for (const tier of Object.values(QUALITY)) expect(tier.staffBudget).toBeLessThan(tier.animalBudget);
    const r = chooseDrawn(row(30), cam(), { budget: QUALITY.low.staffBudget, standins: false });
    expect(r.full).toBe(QUALITY.low.staffBudget);
    expect(r.standin).toBe(0);
    expect([...r.choices.values()].filter((c) => c.mode === 'none')).toHaveLength(30 - QUALITY.low.staffBudget);
  });
});

describe('detail by distance and the margins (PRD §17.1)', () => {
  test('high close up, then medium, then low; the tier caps the best (Low never uses high)', () => {
    expect(resolutionAt(10, 'high')).toBe('high');
    expect(resolutionAt(DRAW.high + 1, 'high')).toBe('medium');
    expect(resolutionAt(DRAW.medium + 1, 'high')).toBe('low');
    expect(resolutionAt(10, 'medium')).toBe('medium');
    expect(resolutionAt(10, 'low')).toBe('low');
  });

  test('a resolution holds until its switch is crossed by the margin, both ways', () => {
    const edge = DRAW.high;
    expect(resolutionAt(edge + DRAW.margin / 2, 'high', 'high')).toBe('high');
    expect(resolutionAt(edge + DRAW.margin + 1, 'high', 'high')).toBe('medium');
    expect(resolutionAt(edge - DRAW.margin / 2, 'high', 'medium')).toBe('medium');
    expect(resolutionAt(edge - DRAW.margin - 1, 'high', 'medium')).toBe('high');
  });

  test('an animal pacing across the edge of the full range doesn’t flicker between a model and a stand-in', () => {
    const at = (x) => [{ id: 1, x, y: 0, z: 0, r: 1 }];
    const camera = { eye: { x: 0, y: 0, z: 0 }, focus: { x: 0, z: 0 }, dist: 30, planes: null };
    let prev = new Map();
    const seen = [];
    for (const x of [DRAW.full - 3, DRAW.full + 3, DRAW.full - 2, DRAW.full + 4, DRAW.full + DRAW.margin + 2, DRAW.full + 4, DRAW.full - 1]) {
      prev = chooseDrawn(at(x), camera, { budget: 5 }, prev).choices;
      seen.push(prev.get(1).mode);
    }
    // Full until it walks out past the margin; then a stand-in until it's back inside the range.
    expect(seen).toEqual(['full', 'full', 'full', 'full', 'standin', 'standin', 'full']);
  });

  test('two animals at nearly the same distance at the budget’s edge don’t swap every frame', () => {
    const camera = cam();
    let prev = chooseDrawn([{ id: 1, x: 10, y: 0, z: 0, r: 1 }, { id: 2, x: 11, y: 0, z: 0, r: 1 }], camera, { budget: 1 }).choices;
    expect(prev.get(1).mode).toBe('full');
    // Animal 2 steps a little nearer than 1: 1 keeps its model until 2 is `keep` metres nearer.
    prev = chooseDrawn([{ id: 1, x: 10, y: 0, z: 0, r: 1 }, { id: 2, x: 10 - DRAW.keep / 2, y: 0, z: 0, r: 1 }], camera, { budget: 1 }, prev).choices;
    expect(prev.get(1).mode).toBe('full');
    prev = chooseDrawn([{ id: 1, x: 10, y: 0, z: 0, r: 1 }, { id: 2, x: 10 - DRAW.keep - 1, y: 0, z: 0, r: 1 }], camera, { budget: 1 }, prev).choices;
    expect(prev.get(2).mode).toBe('full');
    expect(prev.get(1).mode).toBe('standin');
  });

  test('the same world, camera and budget give the same choice', () => {
    const items = row(120, (i) => ({ warning: i % 17 === 0, baby: i % 11 === 0 }));
    const a = chooseDrawn(items, cam(), { budget: 40, best: 'medium' });
    const b = chooseDrawn([...items].reverse(), cam(), { budget: 40, best: 'medium' });
    expect([...b.choices.entries()].sort((x, y) => x[0] - y[0])).toEqual([...a.choices.entries()].sort((x, y) => x[0] - y[0]));
  });
});

describe('from the world state', () => {
  test('animal items carry the warnings, babies and the selected animal; sounds come only from full models', () => {
    const s = createWorld({ seed: 6 });
    s.flags.tutorial = 'done';
    const pen = s.placements.filter((p) => p.kind === 'enclosure')[1];
    const mum = createAnimal(s, { species: 'domestic-goat', sex: 'female', enclosure: pen.id, bornMinute: s.clock.minute - 3 * DAYS_PER_YEAR * MINUTES_PER_DAY });
    const kid = createAnimal(s, { species: 'domestic-goat', sex: 'male', enclosure: pen.id, bornMinute: s.clock.minute - 2 * MINUTES_PER_DAY });
    mum.stats.food = 5;
    const items = animalItems(s, s.clock.minute, { selected: s.animals[0].id });
    const by = Object.fromEntries(items.map((it) => [it.id, it]));
    expect(by[s.animals[0].id].selected).toBe(true);
    expect(by[mum.id].warning).toBe(true);
    expect(by[kid.id].baby).toBe(true);
    // Without the scene's positions, each stands in its enclosure's middle (metres).
    expect(by[kid.id].x).toBeCloseTo((pen.x + 3) * 2);
    // An animal on the loose stands where it waits.
    kid.escape = { minute: s.clock.minute, x: 10.5, z: 20.5 };
    expect(animalItems(s).find((it) => it.id === kid.id)).toMatchObject({ x: 21, z: 41 });
    // The scene's own positions win.
    expect(animalItems(s, s.clock.minute, { positionOf: (a) => (a.id === mum.id ? { x: 1, y: 2, z: 3 } : null) }).find((it) => it.id === mum.id)).toMatchObject({ x: 1, y: 2, z: 3 });
    const r = chooseDrawn(items, { eye: { x: by[kid.id].x, y: 30, z: by[kid.id].z + 30 }, focus: { x: by[kid.id].x, z: by[kid.id].z }, dist: 42 }, { budget: 2 });
    expect(audibleOf(r.choices)).toEqual([s.animals[0].id, mum.id]);
  });
});

test('the selection’s overview is the camera’s', async () => {
  const { OVERVIEW_DIST } = await import('../src/game/camera.js');
  expect(DRAW.overview).toBe(OVERVIEW_DIST);
});
