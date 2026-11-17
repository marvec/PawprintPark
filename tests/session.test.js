// The keeper, the session and the main loop (milestone 4): walking with collisions, routes to a tapped spot, the
// clock only moving when the loop steps, and a smoke test that drives the loop with random input.

import { describe, expect, test } from 'bun:test';
import { SIZES, V1_BIOMES } from '../src/core/build.js';
import { findRoute, fits, stepKeeper, walkGrid } from '../src/core/keeper.js';
import { generateMap } from '../src/core/map.js';
import { gateTile } from '../src/core/enclosure.js';
import { buildPathNetwork, eachTile, footprintRect } from '../src/core/paths.js';
import { buyablePlots, isTileUnlocked } from '../src/core/plots.js';
import { createRng } from '../src/core/rng.js';
import { createSession } from '../src/core/session.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { MINUTES_PER_DAY } from '../src/core/time.js';

const SEED = 7;
const map = generateMap(SEED);
const fresh = () => createSession(createWorld({ seed: SEED }), { map });

describe('the keeper', () => {
  test('starts on the avenue inside the gate, on walkable ground', () => {
    const s = fresh();
    const k = s.state.keeper;
    expect(fits(s.grid, map.size, k.x, k.z)).toBe(true);
    expect(s.network.path[Math.floor(k.z) * map.size + Math.floor(k.x)]).toBe(1);
  });

  test('cannot walk into a building, over a fence, onto locked land or into water', () => {
    const s = fresh();
    const grid = walkGrid(map, s.state.plots, s.state.placements);
    for (const p of s.state.placements) {
      const r = footprintRect(p);
      const gate = p.kind === 'enclosure' ? gateTile(p) : null;
      eachTile(p, (x, z) => {
        const ring = x === r.x0 || z === r.z0 || x === r.x1 - 1 || z === r.z1 - 1;
        // Buildings are solid; an enclosure's fence ring is too, except for its keeper gate.
        if (!gate || (ring && !(x === gate.x && z === gate.z))) expect(grid[z * map.size + x]).toBe(0);
        else expect(grid[z * map.size + x]).toBe(1);
      });
    }
    expect(grid[0]).toBe(0);
    // Walk north for a long time: the keeper stops at the edge of the zoo's land.
    const k = { ...s.state.keeper };
    for (let i = 0; i < 600; i++) stepKeeper(k, grid, map.size, 0, -1, 0.2);
    expect(fits(grid, map.size, k.x, k.z)).toBe(true);
    expect(k.z).toBeGreaterThanOrEqual(map.start.z0);
  });

  test('slides along a wall instead of stopping dead', () => {
    const s = fresh();
    const grid = s.grid;
    const k = { ...s.state.keeper };
    // Push diagonally into the gate behind the keeper: it keeps moving sideways.
    for (let i = 0; i < 40; i++) stepKeeper(k, grid, map.size, 0.7, 0.7, 0.2);
    expect(k.x).toBeGreaterThan(s.state.keeper.x + 2);
  });

  test('finds a route around enclosures to a tapped spot, and none to locked land', () => {
    const s = fresh();
    const k = s.state.keeper;
    const pen = s.state.placements.find((p) => p.id === s.state.animals[0].enclosure);
    // The far side of the sheep's enclosure.
    const tx = pen.x + 3;
    const tz = pen.z - 2;
    const r = findRoute(s.grid, map.size, k.x, k.z, tx, tz);
    expect(r).not.toBeNull();
    expect(r.at(-1)).toEqual({ x: tx, z: tz });
    expect(findRoute(s.grid, map.size, k.x, k.z, 10, 10)).toBeNull();
    // A tap inside an enclosure walks to the nearest spot outside it.
    const inside = findRoute(s.grid, map.size, k.x, k.z, pen.x + 3, pen.z + 3);
    expect(fits(s.grid, map.size, inside.at(-1).x, inside.at(-1).z)).toBe(true);
  });

  test('walking to a spot gets there through the loop', () => {
    const s = fresh();
    const k = s.state.keeper;
    const to = { x: k.x + 0.2, z: k.z - 6.3 };
    expect(fits(s.grid, map.size, to.x, to.z)).toBe(true);
    expect(s.walkTo(to.x, to.z)).toBe(true);
    for (let i = 0; i < 1200 && s.route.length; i++) s.step(1 / 60);
    expect(Math.hypot(k.x - to.x, k.z - to.z)).toBeLessThan(0.01);
    // Steering by hand cancels a route.
    s.walkTo(to.x + 5, to.z);
    s.step(1 / 60, { move: { x: 0, z: 1 } });
    expect(s.route).toEqual([]);
  });
});

describe('the clock in the loop', () => {
  test('only moves when the loop steps, and not while a menu pauses it', () => {
    const s = fresh();
    const m0 = s.state.clock.minute;
    s.step(1, { paused: true });
    expect(s.state.clock.minute).toBe(m0);
    s.step(1);
    expect(s.state.clock.minute).toBe(m0 + 12);
    // A loaded save goes on where it stopped, however long the game was closed.
    const back = createSession(deserialize(serialize(s.state)), { map });
    expect(back.state.clock.minute).toBe(m0 + 12);
  });

  test('a day boundary is reported once (for the autosave), and the night skip ends at 6:00', () => {
    const s = fresh();
    let days = 0;
    for (let i = 0; i < 120 * 60; i++) days += s.step(1 / 60).days.length;
    expect(days).toBe(1);
    s.state.clock.minute = Math.floor(s.state.clock.minute / MINUTES_PER_DAY) * MINUTES_PER_DAY + 22 * 60;
    expect(s.skipNight()).toBe(true);
    for (let i = 0; i < 60 * 60 && s.state.clock.skipNight; i++) s.step(1 / 60);
    expect(s.state.clock.minute % MINUTES_PER_DAY).toBe(6 * 60);
  });
});

describe('main loop smoke test', () => {
  test('random input for 20,000 frames keeps the world consistent and the save exact', () => {
    const rng = createRng(4242);
    const s = fresh();
    s.addStars(400);
    s.state.coins = 200000;
    const st = s.state;
    let lastMinute = st.clock.minute;
    let move = { x: 0, z: 0 };
    let placed = 0;
    for (let frame = 0; frame < 20000; frame++) {
      const roll = rng.next();
      if (roll < 0.02) move = { x: rng.range(-1, 1), z: rng.range(-1, 1) };
      else if (roll < 0.03) move = { x: 0, z: 0 };
      else if (roll < 0.035) s.walkTo(st.keeper.x + rng.range(-30, 30), st.keeper.z + rng.range(-30, 30));
      else if (roll < 0.037) s.setSpeed(rng.int(0, 3));
      else if (roll < 0.038) s.skipNight();
      else if (roll < 0.043) {
        const item = { kind: 'enclosure', size: SIZES[rng.int(0, 1)], biome: V1_BIOMES[rng.int(0, V1_BIOMES.length - 1)] };
        const spot = { x: rng.int(map.start.x0 - 24, map.start.x1 + 24), z: rng.int(map.start.z0 - 24, map.start.z1), rot: rng.int(0, 3) };
        if (s.place(item, spot).ok) placed++;
      } else if (roll < 0.045) {
        const p = st.placements[rng.int(0, st.placements.length - 1)];
        s.move(p.id, { x: p.x + rng.int(-6, 6), z: p.z + rng.int(-6, 6), rot: rng.int(0, 3) });
      } else if (roll < 0.046) {
        const p = st.placements[rng.int(0, st.placements.length - 1)];
        s.sell(p.id);
      } else if (roll < 0.047) {
        const options = buyablePlots(st.plots);
        s.buyPlot(options[rng.int(0, options.length - 1)]);
      }
      s.step(rng.range(0, 0.05), { move, paused: rng.next() < 0.05 });

      expect(st.clock.minute).toBeGreaterThanOrEqual(lastMinute);
      lastMinute = st.clock.minute;
      if (frame % 250 === 0) {
        expect(fits(s.grid, map.size, st.keeper.x, st.keeper.z)).toBe(true);
        expect(st.coins).toBeGreaterThanOrEqual(0);
        expect(st.stars).toBeGreaterThanOrEqual(0);
        expect(buildPathNetwork(map, st.plots, st.placements).failed).toEqual([]);
      }
    }
    expect(placed).toBeGreaterThan(0);
    // Every footprint stands on the zoo's own dry land.
    for (const p of st.placements) eachTile(p, (x, z) => {
      expect(isTileUnlocked(st.plots, x, z)).toBe(true);
      expect(map.water[z * map.size + x]).toBe(0);
    });
    // The save reloads identically, and the reloaded session carries on the same way.
    const text = serialize(st);
    const back = createSession(deserialize(text), { map });
    expect(serialize(back.state)).toBe(text);
    for (const sess of [s, back]) for (let i = 0; i < 300; i++) sess.step(1 / 60, { move: { x: 0.6, z: -0.8 } });
    expect(serialize(back.state)).toBe(serialize(s.state));
  }, 60000);
});
