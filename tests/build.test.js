// Build mode rules (milestone 4): costs from the economy file, placing, moving, turning, selling, buying land.

import { describe, expect, test } from 'bun:test';
import { buyPlot, checkMove, checkPlace, enclosureCost, enclosureNumber, movePlacement, placeItem, plotCost, sellInfo, sellPlacement } from '../src/core/build.js';
import { generateMap } from '../src/core/map.js';
import { buildPathNetwork, footprintRect } from '../src/core/paths.js';
import { buyablePlots } from '../src/core/plots.js';
import { createWorld } from '../src/core/state.js';
import { ECONOMY } from '../src/data/economy.js';

const SEED = 7;
const map = generateMap(SEED);
const SAVANNA_M = { kind: 'enclosure', size: 'M', biome: 'african-savanna' };

/** A zoo with stars to spend, and the first spot where an item fits, scanning the start area. */
function setup(stars = 200) {
  const state = createWorld({ seed: SEED });
  state.stars = stars;
  // Every biome open: these tests are about building; levels have their own (economy.test.js).
  state.level = 50;
  return state;
}
function firstSpot(state, item, want = (r) => r.ok, rot = 0) {
  const net = buildPathNetwork(map, state.plots, state.placements);
  for (let z = map.start.z0; z < map.start.z1; z += 1) {
    for (let x = map.start.x0; x < map.start.x1; x += 1) {
      const r = checkPlace(state, map, item, { x, z, rot }, net);
      if (want(r)) return { x, z, rot };
    }
  }
  return null;
}

describe('costs', () => {
  test('enclosures cost stars that grow with each one owned, and coins by size (economy.md §3.5)', () => {
    const state = setup();
    // A new zoo owns two enclosures: 5 × (1 + 0.08 × 2) = 5.8 → 6 stars for an S.
    expect(enclosureCost(state, 'S')).toEqual({ stars: 6, coins: ECONOMY.enclosureCoins.S });
    expect(enclosureCost(state, 'XL').stars).toBe(Math.round(30 * 1.16));
    expect(plotCost(state)).toEqual({ stars: 15, coins: 0 });
  });

  test('without enough stars or coins, nothing is built and nothing is paid', () => {
    const state = setup(0);
    const spot = firstSpot(setup(), SAVANNA_M);
    expect(placeItem(state, map, SAVANNA_M, spot)).toEqual({ ok: false, reason: 'stars' });
    state.stars = 100;
    state.coins = 10;
    expect(placeItem(state, map, SAVANNA_M, spot)).toEqual({ ok: false, reason: 'coins' });
    expect(state.placements).toHaveLength(6);
    expect(state.stars).toBe(100);
  });
});

describe('placing', () => {
  test('a valid spot builds a clean, empty, unnamed enclosure and charges for it', () => {
    const state = setup();
    const spot = firstSpot(state, SAVANNA_M);
    expect(spot).not.toBeNull();
    const cost = enclosureCost(state, 'M');
    const r = placeItem(state, map, SAVANNA_M, spot);
    expect(r.ok).toBe(true);
    expect(r.placement).toMatchObject({ kind: 'enclosure', size: 'M', biome: 'african-savanna', ...spot, name: null });
    expect(r.placement.care.cleanliness).toBe(100);
    expect(state.stars).toBe(200 - cost.stars);
    expect(state.coins).toBe(ECONOMY.startingCoins - cost.coins);
    expect(buildPathNetwork(map, state.plots, state.placements).failed).toEqual([]);
    expect(enclosureNumber(state, r.placement.id)).toBe(1);
  });

  test('refusals come with the reason the ghost shows', () => {
    const state = setup();
    const gate = state.placements.find((p) => p.kind === 'entrance-gate');
    expect(checkPlace(state, map, SAVANNA_M, { x: gate.x, z: gate.z, rot: 0 }).reason).toBe('overlap');
    expect(checkPlace(state, map, SAVANNA_M, { x: 2, z: 2, rot: 0 }).reason).toBe('locked');
    expect(firstSpot(state, SAVANNA_M, (r) => r.reason === 'path')).not.toBeNull();
    expect(checkPlace(state, map, { kind: 'enclosure', size: 'M', biome: 'desert' }, { x: 100, z: 200, rot: 0 }).reason).toBe('unknown');
  });
});

describe('moving, turning and selling', () => {
  test('an enclosure moves and turns for free, and the paths follow', () => {
    const state = setup();
    const { placement } = placeItem(state, map, SAVANNA_M, firstSpot(state, SAVANNA_M));
    const coins = state.coins;
    // Turn it where it stands, or find somewhere else it fits turned.
    let spot = { x: placement.x, z: placement.z, rot: 1 };
    if (!checkMove(state, map, placement.id, spot).ok) {
      spot = null;
      for (let z = map.start.z0; z < map.start.z1 && !spot; z++) {
        for (let x = map.start.x0; x < map.start.x1 && !spot; x++) if (checkMove(state, map, placement.id, { x, z, rot: 1 }).ok) spot = { x, z, rot: 1 };
      }
    }
    const r = movePlacement(state, map, placement.id, spot);
    expect(r.ok).toBe(true);
    expect(state.placements.at(-1)).toMatchObject({ id: placement.id, ...spot });
    expect(state.coins).toBe(coins);
    expect(buildPathNetwork(map, state.plots, state.placements).failed).toEqual([]);
  });

  test('the entrance gate stays put', () => {
    const state = setup();
    const gate = state.placements.find((p) => p.kind === 'entrance-gate');
    expect(checkMove(state, map, gate.id, { x: gate.x + 1, z: gate.z, rot: gate.rot })).toEqual({ ok: false, reason: 'fixed' });
  });

  test('only an empty enclosure sells, for half its coin price', () => {
    const state = setup();
    const sheepPen = state.animals[0].enclosure;
    expect(sellInfo(state, map, sheepPen)).toMatchObject({ ok: false, reason: 'occupied' });
    const store = state.placements.find((p) => p.kind === 'storehouse');
    expect(sellInfo(state, map, store.id)).toMatchObject({ ok: false, reason: 'fixed' });
    const { placement } = placeItem(state, map, SAVANNA_M, firstSpot(state, SAVANNA_M));
    const coins = state.coins;
    const r = sellPlacement(state, map, placement.id);
    expect(r).toEqual({ ok: true, refund: ECONOMY.enclosureCoins.M * ECONOMY.sellRefund });
    expect(state.coins).toBe(coins + 750);
    expect(state.placements.some((p) => p.id === placement.id)).toBe(false);
  });
});

describe('land', () => {
  test('a plot next to the zoo can be bought with stars, and then built on', () => {
    const state = setup(40);
    const [next] = buyablePlots(state.plots);
    expect(buyPlot(state, 0)).toEqual({ ok: false, reason: 'not-buyable' });
    expect(buyPlot(state, next)).toEqual({ ok: true, stars: 15 });
    expect(state.plots).toContain(next);
    expect(state.stars).toBe(25);
    // The next one costs more (15 × 1.25), and 25 stars still pay for it.
    expect(plotCost(state).stars).toBe(19);
    state.stars = 3;
    expect(buyPlot(state, buyablePlots(state.plots)[0])).toEqual({ ok: false, reason: 'stars' });
  });

  test('footprints never overlap after a run of builds', () => {
    const state = setup(10000);
    state.coins = 1e7;
    for (const size of ['S', 'M', 'S', 'L']) {
      const item = { kind: 'enclosure', size, biome: 'farmyard' };
      const spot = firstSpot(state, item);
      if (spot) expect(placeItem(state, map, item, spot).ok).toBe(true);
    }
    const seen = new Set();
    for (const p of state.placements) {
      const r = footprintRect(p);
      for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) {
        expect(seen.has(z * 1000 + x)).toBe(false);
        seen.add(z * 1000 + x);
      }
    }
  });
});
