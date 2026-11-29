// Build mode rules (PRD §4, §5, §3): what things cost, placing, moving, rotating and selling, and buying land. Pure:
// each action checks the rules, then changes the world state or says why not. The path network is derived from the
// placements, so every action that changes them ends with the network still connecting everything.

import { isJoined, newCare, STARTING_EQUIPMENT } from './enclosure.js';
import { ECONOMY } from '../data/economy.js';
import { BIOMES, ENCLOSURE_SIZES, FOOTPRINTS } from '../data/world.js';
import { buildPathNetwork, canPlace } from './paths.js';
import { buyablePlots, plotStarCost, unlockPlot } from './plots.js';
import { newId } from './state.js';
import { earn, spend } from './ledger.js';
import { leaveZones } from './areas.js';
import { biomeLevel, isUnlocked, pieceLevel } from './progression.js';
import { holidayOfPiece } from './holidays.js';

/**
 * A shop item that goes on the grid: an enclosure, or a piece (a facility, a decoration, a holiday decoration or a
 * landmark, by its id; the placement's kind is that id).
 * @typedef {{ kind: 'enclosure', size: keyof typeof ENCLOSURE_SIZES, biome: string } | { kind: 'piece', id: string }} BuildItem
 * @typedef {{ x: number, z: number, rot: 0 | 1 | 2 | 3 }} Spot
 * @typedef {{ stars: number, coins: number }} Cost
 * @typedef {'off-map' | 'locked' | 'water' | 'steep' | 'overlap' | 'path' | 'no-path' | 'stars' | 'coins' | 'fixed'
 *   | 'occupied' | 'cut-off' | 'unknown' | 'not-buyable' | 'joined' | 'level' | 'owned' | 'holiday'} Refusal
 */

export const V1_BIOMES = BIOMES.filter((b) => b.v1).map((b) => b.id);
export const SIZES = /** @type {(keyof typeof ENCLOSURE_SIZES)[]} */ (Object.keys(ENCLOSURE_SIZES));

const enclosureCount = (state) => state.placements.filter((p) => p.kind === 'enclosure').length;

/** Stars and coins for a new enclosure (economy.md §3.5): the stars grow with each enclosure owned. */
export function enclosureCost(state, size) {
  return {
    stars: Math.round(ECONOMY.enclosureStars[size] * (1 + ECONOMY.enclosureGrowth * enclosureCount(state))),
    coins: ECONOMY.enclosureCoins[size],
  };
}

/**
 * Pieces the shop sells: facilities (not a second storehouse), decorations, holiday decorations (only during their
 * holiday) and landmarks.
 */
export const PIECE_GROUPS = ['facility', 'decoration', 'seasonal', 'landmark'];
export const isPiece = (id) => PIECE_GROUPS.includes(FOOTPRINTS[id]?.group) && id !== 'storehouse';

/** A piece's price in coins (pieces cost no stars). */
export function piecePrice(id) {
  const g = FOOTPRINTS[id]?.group;
  if (g === 'facility') return ECONOMY.facilities[id]?.price ?? 0;
  if (g === 'decoration') return ECONOMY.decorations[id]?.price ?? 0;
  if (g === 'seasonal') return ECONOMY.seasonal[id]?.price ?? 0;
  if (g === 'landmark') return ECONOMY.landmarks.find((l) => l.id === id)?.price ?? 0;
  return 0;
}

/** What a shop item costs. */
export const itemCost = (state, item) => (item.kind === 'piece' ? { stars: 0, coins: piecePrice(item.id) } : enclosureCost(state, item.size));

/** Landmarks are one of a kind. */
export const ownsLandmark = (state, id) => FOOTPRINTS[id]?.group === 'landmark' && state.placements.some((p) => p.kind === id);

/** What the next land plot costs. */
export const plotCost = (state) => ({ stars: plotStarCost(state.plots), coins: 0 });

/** What the player is short of for a cost, or null when they can pay. Stars are checked first. */
export function shortOf(state, cost) {
  if (state.stars < cost.stars) return 'stars';
  if (state.coins < cost.coins) return 'coins';
  return null;
}

/** Whether a shop item is something this milestone can build. */
export function isBuildItem(item) {
  if (item?.kind === 'piece') return isPiece(item.id);
  return !!item && item.kind === 'enclosure' && item.size in ENCLOSURE_SIZES && V1_BIOMES.includes(item.biome);
}

/** The placement a shop item would make at a spot. */
export const candidateFor = (item, spot, id = -1) =>
  item.kind === 'piece'
    ? { id, kind: item.id, x: spot.x, z: spot.z, rot: spot.rot }
    : { id, kind: item.kind, size: item.size, biome: item.biome, x: spot.x, z: spot.z, rot: spot.rot };

/**
 * Whether a shop item fits at a spot, and what it would cost. The ghost uses this as it moves. `holiday` is today's
 * real-world holiday (the page knows the date): holiday decorations are sold only during theirs.
 * @returns {{ ok: true, route: number[], cost: Cost } | { ok: false, reason: Refusal, cost: Cost }}
 */
export function checkPlace(state, map, item, spot, network = buildPathNetwork(map, state.plots, state.placements), { holiday = null } = {}) {
  if (!isBuildItem(item)) return { ok: false, reason: 'unknown', cost: { stars: 0, coins: 0 } };
  const cost = itemCost(state, item);
  // Biomes, facilities, decorations and landmarks open with levels (economy.md §5); a landmark is one of a kind.
  if (item.kind === 'piece') {
    if ((state.level ?? 1) < pieceLevel(item.id)) return { ok: false, reason: 'level', cost, level: pieceLevel(item.id) };
    if (ownsLandmark(state, item.id)) return { ok: false, reason: 'owned', cost };
    const season = holidayOfPiece(item.id);
    if (season && season !== holiday) return { ok: false, reason: 'holiday', cost };
  } else if (!isUnlocked(state, 'biome', item.biome)) return { ok: false, reason: 'level', cost, level: biomeLevel(item.biome) };
  const fit = canPlace(map, state.plots, state.placements, candidateFor(item, spot), network);
  if (!fit.ok) return { ok: false, reason: fit.reason, cost };
  const short = shortOf(state, cost);
  if (short) return { ok: false, reason: short, cost };
  return { ok: true, route: fit.route, cost };
}

/**
 * Builds a shop item: pays for it and adds the placement (a new enclosure is clean, empty and unnamed).
 * @returns {{ ok: true, placement: object } | { ok: false, reason: Refusal }}
 */
export function placeItem(state, map, item, spot, network, opts = {}) {
  const check = checkPlace(state, map, item, spot, network, opts);
  if (!check.ok) return { ok: false, reason: check.reason };
  state.stars -= check.cost.stars;
  spend(state, 'building', check.cost.coins);
  const placement = {
    ...candidateFor(item, spot, newId(state)),
    ...(item.kind === 'enclosure' ? { name: null, care: newCare(), equipment: [...STARTING_EQUIPMENT], upgrade: 0 } : {}),
  };
  state.placements.push(placement);
  return { ok: true, placement };
}

/** The entrance gate, the trophy shelf and the conservation wall stay where they are; everything else can move. */
export const canMove = (p) => !!p && p.kind !== 'entrance-gate' && FOOTPRINTS[p.kind]?.group !== 'entrance';

/**
 * Whether a placement can move (or turn) to a spot. Moving takes it out and puts it back last, so its route is laid
 * after everyone else's, exactly as `canPlace` checks it.
 * @returns {{ ok: true, route: number[] } | { ok: false, reason: Refusal }}
 */
export function checkMove(state, map, id, spot) {
  const p = state.placements.find((q) => q.id === id);
  if (!p) return { ok: false, reason: 'unknown' };
  if (!canMove(p)) return { ok: false, reason: 'fixed' };
  // A part of a joined enclosure stays put: split it first.
  if (isJoined(state, p)) return { ok: false, reason: 'joined' };
  const others = state.placements.filter((q) => q !== p);
  const fit = canPlace(map, state.plots, others, { ...p, ...spot });
  if (!fit.ok) return fit;
  // Taking it out can change the routes of the things placed after it; they must all still connect.
  const net = buildPathNetwork(map, state.plots, [...others, { ...p, ...spot }]);
  if (net.failed.length) return { ok: false, reason: 'cut-off' };
  return fit;
}

/** Moves or turns a placement. Free: build mode only charges for new things. */
export function movePlacement(state, map, id, spot) {
  const check = checkMove(state, map, id, spot);
  if (!check.ok) return check;
  const i = state.placements.findIndex((q) => q.id === id);
  const [p] = state.placements.splice(i, 1);
  Object.assign(p, { x: spot.x, z: spot.z, rot: spot.rot });
  state.placements.push(p);
  return { ok: true, placement: p };
}

/**
 * Whether a placement can be sold, and the refund. Enclosures sell when empty (the animals have to move out first);
 * facilities, decorations and landmarks sell for part of their price; the gate, the storehouse and the entrance's
 * pieces stay. Selling must not leave anything without a path.
 * @returns {{ ok: true, refund: number } | { ok: false, reason: Refusal, refund: number }}
 */
export function sellInfo(state, map, id) {
  const p = state.placements.find((q) => q.id === id);
  if (!p) return { ok: false, reason: 'unknown', refund: 0 };
  if (isPiece(p.kind)) {
    const refund = Math.round(piecePrice(p.kind) * ECONOMY.pieceRefund);
    const net = buildPathNetwork(map, state.plots, state.placements.filter((q) => q !== p));
    return net.failed.length ? { ok: false, reason: 'cut-off', refund } : { ok: true, refund };
  }
  const refund = p.kind === 'enclosure' ? Math.round(ECONOMY.enclosureCoins[p.size] * ECONOMY.sellRefund) : 0;
  if (p.kind !== 'enclosure') return { ok: false, reason: 'fixed', refund };
  if (isJoined(state, p)) return { ok: false, reason: 'joined', refund };
  if (state.animals.some((a) => a.enclosure === id)) return { ok: false, reason: 'occupied', refund };
  const net = buildPathNetwork(map, state.plots, state.placements.filter((q) => q !== p));
  if (net.failed.length) return { ok: false, reason: 'cut-off', refund };
  return { ok: true, refund };
}

/** Sells a placement and pays back part of its price. */
export function sellPlacement(state, map, id) {
  const info = sellInfo(state, map, id);
  if (!info.ok) return info;
  state.placements = state.placements.filter((q) => q.id !== id);
  earn(state, 'refunds', info.refund);
  // Work areas and staff zones forget a sold enclosure; night staff without a bed go back on days.
  leaveZones(state, [id]);
  const beds = state.placements.filter((q) => q.kind === 'quarters').length * ECONOMY.quartersBeds;
  for (const m of (state.staff ?? []).filter((x) => x.night).slice(beds)) m.night = false;
  return info;
}

/**
 * Buys a land plot next to the zoo with stars.
 * @returns {{ ok: true, stars: number } | { ok: false, reason: Refusal }}
 */
export function buyPlot(state, index) {
  if (!buyablePlots(state.plots).includes(index)) return { ok: false, reason: 'not-buyable' };
  const cost = plotCost(state);
  const short = shortOf(state, cost);
  if (short) return { ok: false, reason: short };
  state.plots = unlockPlot(state.plots, index);
  state.stars -= cost.stars;
  return { ok: true, stars: cost.stars };
}

/** An enclosure's number within its biome, in the order they were built, for its default name ("Savanna 2"). */
export function enclosureNumber(state, id) {
  const p = state.placements.find((q) => q.id === id);
  if (!p || p.kind !== 'enclosure') return 0;
  return state.placements.filter((q) => q.kind === 'enclosure' && q.biome === p.biome && q.id <= id).length;
}

/** Adds stars (the free "Get stars" packs, for now). */
export function addStars(state, n) {
  state.stars += Math.max(0, Math.round(n));
  return state.stars;
}
