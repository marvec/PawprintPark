// Drawing a big zoo (PRD §17.1): which animals (and staff) get full models, at which mesh resolution, which ones a
// cheap stand-in, and when the overview shows badges instead. A pure function of the world state, the camera and the
// tier's budget, so it runs under bun test; the scene (src/game/view.js) only follows what it says.
//
// Every animal is always simulated; this only chooses what is drawn:
// - Zoomed out past `DRAW.overview`: nothing (the overview shows a badge per enclosure).
// - Off screen (outside the camera's frustum): nothing.
// - Within `DRAW.full` of the camera's eye: full models, up to the budget, in priority order: the selected animal,
//   animals with an active warning, babies, then the nearest to the camera's focus point. Each one's mesh resolution
//   follows its distance (high, medium, low), capped by the tier.
// - The rest still on screen, within `DRAW.standin`: stand-ins.
// Every switch has a margin, and models already drawn in full count a little nearer when the budget is full, so
// nothing flickers between two choices from one frame to the next.

import { NEEDS } from '../data/animals.js';
import { DRAW, MESH_ORDER } from '../data/quality.js';
import { ENCLOSURE_SIZES } from '../data/world.js';
import { lifeStage } from './animals.js';
import { warningsOf } from './alerts.js';

/**
 * @typedef {{ id: number, x: number, y?: number, z: number, r?: number, selected?: boolean, warning?: boolean,
 *   baby?: boolean }} DrawItem  a thing that may be drawn, in metres (`r`: its bounding radius)
 * @typedef {{ eye: { x: number, y: number, z: number }, focus: { x: number, z: number }, dist: number,
 *   planes?: number[][] | null }} DrawCamera  `dist`: the camera's distance from its focus; `planes`: the frustum as
 *   six planes `[nx, ny, nz, d]` pointing inward (none: everything is on screen)
 * @typedef {{ mode: 'full' | 'standin' | 'none', res?: 'low' | 'medium' | 'high', rank?: number }} DrawChoice
 */

/** Whether a sphere is inside every plane of a frustum. */
export function inFrustum(planes, x, y, z, r) {
  if (!planes) return true;
  for (const [nx, ny, nz, d] of planes) if (nx * x + ny * y + nz * z + d < -r) return false;
  return true;
}

/** The priority class of an item: 0 selected, 1 an active warning, 2 a baby, 3 anyone else. */
export const priorityOf = (it) => (it.selected ? 0 : it.warning ? 1 : it.baby ? 2 : 3);

/**
 * The mesh resolution for a distance from the eye, capped by the tier's best; a model keeps its resolution until it
 * is `margin` past the switch.
 * @param {'low' | 'medium' | 'high'} best
 * @param {'low' | 'medium' | 'high' | undefined} prev
 */
export function resolutionAt(d, best, prev, opts = DRAW) {
  const cap = MESH_ORDER.indexOf(best);
  const by = (dd) => (dd <= opts.high ? 2 : dd <= opts.medium ? 1 : 0);
  let want = by(d);
  if (prev) {
    const was = MESH_ORDER.indexOf(prev);
    // Coarser now: stay finer until the margin is crossed; finer now: stay coarser until it's crossed.
    if (want < was) want = Math.max(want, by(d - opts.margin));
    else if (want > was) want = Math.min(want, by(d + opts.margin));
  }
  return MESH_ORDER[Math.min(want, cap)];
}

/**
 * Chooses what to draw.
 * @param {DrawItem[]} items
 * @param {DrawCamera} camera
 * @param {{ budget: number, best?: 'low' | 'medium' | 'high', standins?: boolean }} tier `standins: false` (staff)
 *   draws nothing beyond the budget
 * @param {Map<number, DrawChoice>} [prev] last frame's choices, for the margins
 * @returns {{ overview: boolean, choices: Map<number, DrawChoice>, full: number, standin: number }}
 */
export function chooseDrawn(items, camera, { budget, best = 'high', standins = true }, prev = new Map(), opts = DRAW) {
  const choices = new Map();
  if (camera.dist >= opts.overview) {
    for (const it of items) choices.set(it.id, { mode: 'none' });
    return { overview: true, choices, full: 0, standin: 0 };
  }
  const { eye, focus } = camera;
  const ranked = [];
  const rest = [];
  for (const it of items) {
    const r = it.r ?? 1;
    const y = it.y ?? 0;
    const was = prev.get(it.id);
    const eyeDist = Math.hypot(it.x - eye.x, y - eye.y, it.z - eye.z);
    if (!inFrustum(camera.planes, it.x, y + r * 0.5, it.z, r)) {
      choices.set(it.id, { mode: 'none' });
      continue;
    }
    const wasFull = was?.mode === 'full';
    const reach = opts.full + (wasFull ? opts.margin : 0);
    const entry = { it, eyeDist, wasFull, was };
    if (eyeDist <= reach || it.selected) {
      // Nearest the focus first; a model already drawn counts `keep` nearer.
      entry.key = Math.hypot(it.x - focus.x, it.z - focus.z) - (wasFull ? opts.keep : 0);
      ranked.push(entry);
    } else rest.push(entry);
  }
  ranked.sort((a, b) => priorityOf(a.it) - priorityOf(b.it) || a.key - b.key || a.it.id - b.it.id);
  let full = 0;
  ranked.forEach((e, i) => {
    if (i < budget) {
      full++;
      choices.set(e.it.id, { mode: 'full', res: resolutionAt(e.eyeDist, best, e.was?.res, opts), rank: i });
    } else rest.push(e);
  });
  let standin = 0;
  for (const e of rest) {
    const reach = opts.standin + (e.was?.mode === 'standin' ? opts.margin : 0);
    if (standins && e.eyeDist <= reach) {
      standin++;
      choices.set(e.it.id, { mode: 'standin' });
    } else choices.set(e.it.id, { mode: 'none' });
  }
  return { overview: false, choices, full, standin };
}

/**
 * The animals as draw items: where each one is (metres, from `positionOf` when the scene knows, else its
 * enclosure's middle or where it waits on the loose), its size, and its priority (selected, an active warning, a
 * baby).
 * @param {(a: object) => { x: number, y?: number, z: number } | null} [positionOf]
 * @param {number | null} [selected] the selected animal's id; `warned`: the animals with an active warning (a Map or
 *   Set by id; worked out from the alerts when missing)
 * @returns {DrawItem[]}
 */
export function animalItems(state, minute = state.clock.minute, { positionOf = () => null, selected = null, tile = 2, warned = warningsOf(state, minute).animals } = {}) {
  const centres = new Map();
  for (const p of state.placements) if (p.kind === 'enclosure') centres.set(p.id, p);
  return state.animals.map((a) => {
    let at = positionOf(a);
    if (!at) {
      if (a.escape) at = { x: a.escape.x * tile, z: a.escape.z * tile };
      else {
        // Enclosures are square: the middle is half a side in from the corner.
        const p = centres.get(a.enclosure);
        const half = (ENCLOSURE_SIZES[p?.size] ?? 6) / 2;
        at = p ? { x: (p.x + half) * tile, z: (p.z + half) * tile } : { x: 0, z: 0 };
      }
    }
    const size = NEEDS[a.species]?.size ?? 1;
    return { id: a.id, x: at.x, y: at.y ?? 0, z: at.z, r: 0.6 + size * 0.6, selected: a.id === selected, warning: warned.has(a.id), baby: lifeStage(a, minute) === 'baby' };
  });
}

/**
 * The animals that may make sounds (PRD §17.1: only drawn animals, plus the ambient mix): those drawn in full, nearest
 * the focus first. The audio (milestone 11) hooks in here.
 * @param {Map<number, DrawChoice>} choices
 * @returns {number[]} animal ids
 */
export const audibleOf = (choices) =>
  [...choices.entries()]
    .filter(([, c]) => c.mode === 'full')
    .sort((a, b) => a[1].rank - b[1].rank)
    .map(([id]) => id);
