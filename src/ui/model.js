// View models for the game's UI: plain data from the world state for the HUD and the screens. Pure, so the HUD's
// numbers are tested without a DOM. Level, XP, reputation and the weather are placeholders until their systems
// arrive (milestones 6 and 9).

import { enclosureCost, plotCost, shortOf, SIZES, V1_BIOMES } from '../core/build.js';
import { buyablePlots } from '../core/plots.js';
import { calendarOf, isNight, START_MINUTE } from '../core/time.js';

/** XP from a level to the next, as in the mockup's curve (economy.md §5): 30 × level^1.55. */
export const xpToNext = (level) => Math.round(30 * level ** 1.55);

/** A rough temperature by season until the weather system (milestone 9). */
const SEASON_TEMP = { winter: 2, spring: 14, summer: 24, autumn: 12 };

/** What the HUD shows. */
export function hudModel(state) {
  const level = state.level ?? 1;
  return {
    name: state.name,
    level,
    xp: state.xp ?? 0,
    xpNext: xpToNext(level),
    coins: state.coins,
    stars: state.stars,
    reputation: state.reputation ?? 50,
    minute: state.clock.minute,
    speed: state.clock.speed,
    weather: isNight(state.clock.minute) ? 'moon' : 'sun',
    temperature: SEASON_TEMP[calendarOf(state.clock.minute).season],
  };
}

/** Days since the zoo opened, from 1 (the slot picker's "Day 3"). */
export const dayOfPlay = (state) => calendarOf(state.clock.minute).dayIndex - calendarOf(START_MINUTE).dayIndex + 1;

/** The shop's Enclosures section for a biome. */
export function shopModel(state, biome) {
  const plot = plotCost(state);
  return {
    biome,
    biomes: V1_BIOMES,
    coins: state.coins,
    stars: state.stars,
    sizes: SIZES.map((size) => {
      const cost = enclosureCost(state, size);
      return { size, ...cost, short: shortOf(state, cost) };
    }),
    plot: { stars: plot.stars, buyable: buyablePlots(state.plots).length, short: shortOf(state, plot) },
  };
}

/** The land for sale, with each plot's price. */
export function plotsModel(state) {
  const cost = plotCost(state);
  return buyablePlots(state.plots).map((index) => ({ index, stars: cost.stars, short: shortOf(state, cost) }));
}

/**
 * The slot picker's rows.
 * @param {import('../core/slots.js').SlotMeta[]} slots
 * @param {{ now: number, current: number | null, thumb: (id: number) => string | null }} o
 */
export function slotRows(slots, { now, current, thumb }) {
  return slots.map((s) => ({
    id: s.id,
    name: s.name,
    day: s.day,
    level: s.level ?? 1,
    // Wall-clock minutes since the save, for "Saved 5 minutes ago".
    savedAgo: Math.max(0, Math.round((now - s.savedAt) / 60000)),
    bytes: s.bytes,
    thumb: s.hasThumbnail ? thumb(s.id) : null,
    current: s.id === current,
  }));
}
