// Real-world holidays (PRD §13.5): Halloween and Christmas follow the device's date, not the game's calendar. During
// one, its decorations are in the shop and visitors wear its outfits; decorations bought then stay for good. The core
// never reads the clock of the device: the page passes the date in (and the session remembers the holiday).

import { FOOTPRINTS, HOLIDAYS } from '../data/world.js';

export const HOLIDAY_IDS = /** @type {(keyof typeof HOLIDAYS)[]} */ (Object.keys(HOLIDAYS));

/** A month and day as one number (1015 for 15 October), for comparing dates within a year. */
const md = ([m, d]) => m * 100 + d;

/**
 * The holiday on a date, or null.
 * @param {{ month: number, day: number }} date month 1–12
 * @returns {keyof typeof HOLIDAYS | null}
 */
export function holidayOn({ month, day }) {
  const now = md([month, day]);
  for (const id of HOLIDAY_IDS) {
    const from = md(HOLIDAYS[id].from);
    const to = md(HOLIDAYS[id].to);
    if (from <= to ? now >= from && now <= to : now >= from || now <= to) return id;
  }
  return null;
}

/** The holiday of a JS Date (the device's local date), or null. */
export const holidayOfDate = (date) => holidayOn({ month: date.getMonth() + 1, day: date.getDate() });

/**
 * Which season of a holiday a date belongs to, as `id:year` with the year the season starts in: Christmas from
 * 1 December to 6 January is one season, so 3 January counts as the year before. The game keys its once-a-season
 * toast on it. Null without a holiday.
 * @param {Date} date the device's local date
 * @param {keyof typeof HOLIDAYS | null} [id] the holiday (a forced one, say); by default the date's
 */
export function holidaySeasonKey(date, id = holidayOfDate(date)) {
  if (!id || !HOLIDAYS[id]) return null;
  const { from, to } = HOLIDAYS[id];
  const now = md([date.getMonth() + 1, date.getDate()]);
  // A season that runs over the new year: its days before the start date belong to the year before.
  const wraps = md(from) > md(to);
  return `${id}:${date.getFullYear() - (wraps && now < md(from) ? 1 : 0)}`;
}

/** The holiday decorations, by holiday, in shop order. */
export const seasonalOf = (holiday) => Object.keys(FOOTPRINTS).filter((k) => FOOTPRINTS[k].group === 'seasonal' && FOOTPRINTS[k].holiday === holiday);

/** The holiday a decoration belongs to, or null for everything else. */
export const holidayOfPiece = (kind) => (FOOTPRINTS[kind]?.group === 'seasonal' ? FOOTPRINTS[kind].holiday : null);
