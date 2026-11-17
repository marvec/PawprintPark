// The keeper (PRD §4): the player's figure. Walks by direction (WASD, arrows, joystick) with collision, or along a
// route to a tapped or clicked spot. Pure: positions are in tiles (floats); the scene turns them into metres.
//
// The keeper walks on the zoo's own land: dry, not too steep and unlocked. Buildings block; enclosures are walled by
// their fence (the outer ring of their tiles) except at the keeper gate in the front, so the keeper goes in and out
// through the gate. Between the parts of a joined enclosure the fence is down, so the keeper walks across.

import { frameOf, gateTile, partsOf, poolOf, sharedSide } from './enclosure.js';
import { doorTile, eachTile, footprintRect } from './paths.js';
import { isTileUnlocked } from './plots.js';
import { tileSlope } from './map.js';

/** Walking speed in tiles per real second (one tile is 2 m, so 5 m/s). The keeper walks in real time. */
export const KEEPER_SPEED = 2.5;
/** The keeper's radius in tiles, for collisions. */
export const KEEPER_RADIUS = 0.3;
/** Slopes steeper than this (height per tile) are too steep to walk. */
export const MAX_WALK_SLOPE = 1.2;

/** @typedef {{ x: number, z: number, facing: number }} Keeper `facing` in radians, 0 = towards +z. */

/** Where a new zoo's keeper stands: on the avenue, eight tiles in from the gate, facing into the zoo. */
export function startKeeper(placements) {
  const gate = placements.find((p) => p.kind === 'entrance-gate');
  const d = doorTile(gate);
  const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][gate.rot];
  return { x: d.x + 0.5 + dx * 8, z: d.z + 0.5 + dz * 8, facing: Math.atan2(dx, dz) };
}

/**
 * Which tiles the keeper can stand on: 1 for walkable, 0 otherwise.
 * @param {import('./map.js').GameMap} map
 * @param {number[]} plots
 * @param {import('./paths.js').Placement[]} placements
 */
export function walkGrid(map, plots, placements) {
  const n = map.size;
  const grid = new Uint8Array(n * n);
  const land = (x, z) => map.water[z * n + x] === 0 && tileSlope(map, x, z) <= MAX_WALK_SLOPE && isTileUnlocked(plots, x, z);
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) grid[z * n + x] = land(x, z) ? 1 : 0;
  }
  for (const p of placements) {
    const r = footprintRect(p);
    const gate = p.kind === 'enclosure' ? gateTile(p) : null;
    const pool = gate ? poolOf(p) : null;
    const f = frameOf(p);
    eachTile(p, (x, z) => {
      if (x < 0 || z < 0 || x >= n || z >= n) return;
      if (!gate) return void (grid[z * n + x] = 0);
      const ring = x === r.x0 || z === r.z0 || x === r.x1 - 1 || z === r.z1 - 1;
      if (ring && !(x === gate.x && z === gate.z)) grid[z * n + x] = 0;
      // Inside, the ground is walkable where the land is, but not the pool.
      if (pool) {
        const [lx, lz] = f.toLocal(x + 0.5, z + 0.5);
        if (Math.hypot(lx - pool.lx, lz - pool.lz) < pool.r) grid[z * n + x] = 0;
      }
    });
    // The fence is down where the part meets the other parts of its enclosure: the ring tiles along the shared side
    // open up (not the corners, where the outer fence still runs).
    if (!gate) continue;
    for (const q of partsOf(placements, p)) {
      const e = q === p ? null : sharedSide(p, q);
      if (!e) continue;
      for (let t = e.from; t < e.to; t++) {
        const [x, z] = e.axis === 'x' ? [e.at === r.x1 ? r.x1 - 1 : r.x0, t] : [t, e.at === r.z1 ? r.z1 - 1 : r.z0];
        const corner = e.axis === 'x' ? z === r.z0 || z === r.z1 - 1 : x === r.x0 || x === r.x1 - 1;
        if (!corner && x >= 0 && z >= 0 && x < n && z < n && land(x, z)) grid[z * n + x] = 1;
      }
    }
  }
  return grid;
}

const walkable = (grid, n, x, z) => {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  return tx >= 0 && tz >= 0 && tx < n && tz < n && grid[tz * n + tx] === 1;
};

/** Whether a circle of the keeper's radius at (x, z) stands only on walkable tiles. */
export function fits(grid, n, x, z, r = KEEPER_RADIUS) {
  return walkable(grid, n, x - r, z - r) && walkable(grid, n, x + r, z - r) && walkable(grid, n, x - r, z + r) && walkable(grid, n, x + r, z + r);
}

/**
 * Moves the keeper by up to `dist` tiles along (dx, dz), sliding along walls. Returns the distance moved.
 * @param {Keeper} k
 */
export function stepKeeper(k, grid, n, dx, dz, dist) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6 || dist <= 0) return 0;
  const ux = dx / len;
  const uz = dz / len;
  k.facing = Math.atan2(ux, uz);
  let moved = 0;
  // Small sub-steps so a fast frame can't jump a thin wall.
  const steps = Math.ceil(dist / 0.2);
  const d = dist / steps;
  for (let i = 0; i < steps; i++) {
    const nx = k.x + ux * d;
    const nz = k.z + uz * d;
    if (fits(grid, n, nx, nz)) {
      k.x = nx;
      k.z = nz;
      moved += d;
    } else if (Math.abs(ux) > 0.05 && fits(grid, n, nx, k.z)) {
      k.x = nx;
      moved += Math.abs(ux * d);
    } else if (Math.abs(uz) > 0.05 && fits(grid, n, k.x, nz)) {
      k.z = nz;
      moved += Math.abs(uz * d);
    } else break;
  }
  return moved;
}

/** The walkable tile nearest to (x, z), searching outwards up to `radius` tiles; null if none. */
export function nearestWalkable(grid, n, x, z, radius = 12) {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  let best = null;
  let bestD = Infinity;
  for (let r = 0; r <= radius && !best; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const cx = tx + dx;
        const cz = tz + dz;
        if (!walkable(grid, n, cx, cz)) continue;
        const d = Math.hypot(cx + 0.5 - x, cz + 0.5 - z);
        if (d < bestD) {
          bestD = d;
          best = { x: cx, z: cz };
        }
      }
    }
  }
  return best;
}

/** Whether the straight line between two points keeps the keeper on walkable tiles (sampled every 0.25 tiles). */
function clearLine(grid, n, a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!fits(grid, n, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
  }
  return true;
}

const DIRS8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/**
 * A route from (fx, fz) to (tx, tz) over walkable tiles: A* on the 8-neighbour grid (no cutting corners), then
 * straightened where the line is clear. Ends at the target itself when the keeper fits there, otherwise at the
 * middle of the nearest walkable tile. Returns waypoints (excluding the start), [] when already there, or null
 * when there's no way.
 */
export function findRoute(grid, n, fx, fz, tx, tz) {
  let goal = { x: Math.floor(tx), z: Math.floor(tz) };
  let end = { x: tx, z: tz };
  if (!fits(grid, n, tx, tz)) {
    const near = nearestWalkable(grid, n, tx, tz);
    if (!near) return null;
    goal = near;
    end = { x: near.x + 0.5, z: near.z + 0.5 };
  }
  const sx = Math.floor(fx);
  const sz = Math.floor(fz);
  if (!walkable(grid, n, sx, sz)) return null;
  const start = sz * n + sx;
  const target = goal.z * n + goal.x;
  if (start === target) return Math.hypot(end.x - fx, end.z - fz) < 1e-3 ? [] : [end];
  const g = new Float32Array(n * n).fill(Infinity);
  const prev = new Int32Array(n * n).fill(-1);
  const closed = new Uint8Array(n * n);
  const heap = [];
  const push = (f, i) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = 2 * c + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  const h = (i) => {
    const x = i % n;
    const z = (i - x) / n;
    const ax = Math.abs(x - goal.x);
    const az = Math.abs(z - goal.z);
    return Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az);
  };
  g[start] = 0;
  push(h(start), start);
  let found = false;
  while (heap.length) {
    const [, i] = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === target) {
      found = true;
      break;
    }
    const x = i % n;
    const z = (i - x) / n;
    for (const [dx, dz, cost] of DIRS8) {
      const nx = x + dx;
      const nz = z + dz;
      if (!walkable(grid, n, nx, nz)) continue;
      // Diagonals only where both sides are open, so routes never clip a corner.
      if (dx && dz && (!walkable(grid, n, x + dx, z) || !walkable(grid, n, x, z + dz))) continue;
      const j = nz * n + nx;
      const ng = g[i] + cost;
      if (ng < g[j]) {
        g[j] = ng;
        prev[j] = i;
        push(ng + h(j), j);
      }
    }
  }
  if (!found) return null;
  const tiles = [];
  for (let i = target; i !== -1 && i !== start; i = prev[i]) tiles.push(i);
  tiles.reverse();
  const points = tiles.map((i) => ({ x: (i % n) + 0.5, z: Math.floor(i / n) + 0.5 }));
  points[points.length - 1] = end;
  // Straighten: from each point, skip ahead to the furthest one in clear sight.
  const out = [];
  let from = { x: fx, z: fz };
  let k = 0;
  while (k < points.length) {
    let far = k;
    for (let j = points.length - 1; j > k; j--) {
      if (clearLine(grid, n, from, points[j])) {
        far = j;
        break;
      }
    }
    out.push(points[far]);
    from = points[far];
    k = far + 1;
  }
  return out;
}

/**
 * Walks the keeper along a route for `dist` tiles. Returns the route left ([] when arrived).
 * @param {Keeper} k
 * @param {{ x: number, z: number }[]} route
 */
export function followRoute(k, grid, n, route, dist) {
  let left = dist;
  const r = route.slice();
  while (r.length && left > 1e-6) {
    const p = r[0];
    const dx = p.x - k.x;
    const dz = p.z - k.z;
    const d = Math.hypot(dx, dz);
    if (d <= left) {
      if (fits(grid, n, p.x, p.z)) {
        k.x = p.x;
        k.z = p.z;
      }
      if (d > 1e-6) k.facing = Math.atan2(dx, dz);
      left -= d;
      r.shift();
    } else {
      const moved = stepKeeper(k, grid, n, dx, dz, left);
      // Blocked (the world changed under the route): give up.
      if (moved < left * 0.25) return [];
      left = 0;
    }
  }
  return r;
}
