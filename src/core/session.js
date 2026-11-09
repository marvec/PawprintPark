// A game session: one loaded zoo with its derived data (map, path network, walk grid) and the main loop's step.
// Pure, so the whole loop runs under bun test with scripted or random input; the browser adds the scene, the camera
// and the UI on top (src/game/).
//
// Time only moves when step() is called: the page calls it from the render loop, which stops in the background,
// so nothing happens while the game is closed or hidden (PRD §2).

import { addStars, buyPlot, checkMove, checkPlace, movePlacement, placeItem, sellInfo, sellPlacement } from './build.js';
import { findRoute, fits, followRoute, KEEPER_SPEED, nearestWalkable, stepKeeper, walkGrid } from './keeper.js';
import { generateMap } from './map.js';
import { buildPathNetwork } from './paths.js';
import { advanceClock, setSpeed, skipNight } from './time.js';

/**
 * @typedef {{ move?: { x: number, z: number }, paused?: boolean }} StepInput
 *   `move` is the walking direction in map axes (length up to 1; the page turns keys and the joystick by the camera);
 *   `paused` stops the clock (a menu is open) but not the keeper.
 */

/**
 * @param {import('./state.js').WorldState} state
 * @param {{ map?: import('./map.js').GameMap }} [opts] pass the map if it is already generated (it's slow)
 */
export function createSession(state, { map = generateMap(state.seed) } = {}) {
  let network = buildPathNetwork(map, state.plots, state.placements);
  let grid = walkGrid(map, state.plots, state.placements);
  /** @type {{ x: number, z: number }[]} */
  let route = [];
  /** Counts world changes (placements, plots), so the scene knows when to rebuild. */
  let rev = 0;
  let plotsRev = 0;
  const n = map.size;

  /** After the world changes: new paths and walk grid, and a keeper who isn't stuck inside something. */
  function changed({ plots = false } = {}) {
    network = buildPathNetwork(map, state.plots, state.placements);
    grid = walkGrid(map, state.plots, state.placements);
    rev++;
    if (plots) plotsRev++;
    route = [];
    unstick();
  }

  function unstick() {
    const k = state.keeper;
    if (fits(grid, n, k.x, k.z)) return;
    const near = nearestWalkable(grid, n, k.x, k.z, 40);
    if (near) Object.assign(k, { x: near.x + 0.5, z: near.z + 0.5 });
  }
  unstick();

  return {
    state,
    map,
    get network() {
      return network;
    },
    get grid() {
      return grid;
    },
    get rev() {
      return rev;
    },
    get plotsRev() {
      return plotsRev;
    },
    /** The keeper's route left (waypoints in tiles), [] when not walking to a spot. */
    get route() {
      return route;
    },

    /**
     * One frame of the main loop: the clock, then the keeper.
     * @param {number} dt real seconds (the renderer clamps it)
     * @param {StepInput} [input]
     */
    step(dt, input = {}) {
      const events = input.paused ? advanceClock(state.clock, 0) : advanceClock(state.clock, dt);
      const k = state.keeper;
      let moved = 0;
      const mx = input.move?.x ?? 0;
      const mz = input.move?.z ?? 0;
      const push = Math.min(1, Math.hypot(mx, mz));
      if (push > 0.05) {
        // Walking by hand cancels a route.
        route = [];
        moved = stepKeeper(k, grid, n, mx, mz, KEEPER_SPEED * push * dt);
      } else if (route.length) {
        const before = { x: k.x, z: k.z };
        route = followRoute(k, grid, n, route, KEEPER_SPEED * dt);
        moved = Math.hypot(k.x - before.x, k.z - before.z);
      }
      return { ...events, moved, walking: moved > 1e-4 };
    },

    /** Walks the keeper to a spot (tiles). Returns false when there's no way there. */
    walkTo(x, z) {
      const r = findRoute(grid, n, state.keeper.x, state.keeper.z, x, z);
      if (!r) return false;
      route = r;
      return true;
    },
    stopWalking() {
      route = [];
    },

    setSpeed: (s) => setSpeed(state.clock, s),
    skipNight: () => skipNight(state.clock),

    checkPlace: (item, spot) => checkPlace(state, map, item, spot, network),
    checkMove: (id, spot) => checkMove(state, map, id, spot),
    sellInfo: (id) => sellInfo(state, map, id),

    place(item, spot) {
      const r = placeItem(state, map, item, spot, network);
      if (r.ok) changed();
      return r;
    },
    move(id, spot) {
      const r = movePlacement(state, map, id, spot);
      if (r.ok) changed();
      return r;
    },
    sell(id) {
      const r = sellPlacement(state, map, id);
      if (r.ok) changed();
      return r;
    },
    buyPlot(index) {
      const r = buyPlot(state, index);
      if (r.ok) changed({ plots: true });
      return r;
    },
    addStars(count) {
      return addStars(state, count);
    },
  };
}
