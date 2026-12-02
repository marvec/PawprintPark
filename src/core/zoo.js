// The zoo's clock work in one place: what runs each in-game hour, day, month and year (care, staff, visitors, money,
// reputation, rewards, goals, awards). The session's main loop and the pacing simulation both call `runHour`, so the
// game and `bun run sim` run the same core.

import { tickDay, tickHour } from './care.js';
import { dayEconomy, hourEconomy, monthEconomy } from './economy.js';
import { checkAchievements, checkGoals, fillGoals, tickTutorial, yearAwards } from './goals.js';
import { rewardEvents } from './progression.js';
import { onShift, staffHour, zoneOf } from './staff.js';
import { escapesHour, staffCatch } from './escapes.js';
import { inspectionHour, inspectorArrives } from './inspection.js';
import { rollMarket } from './market.js';
import { tutorialGentle } from './care.js';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, HOURS_PER_DAY, MINUTES_PER_HOUR } from './time.js';

/**
 * One in-game hour that just began (`hour` is its absolute index): the care simulation, escapes through broken fences
 * and the staff catching them, visitors and tickets, the welfare inspector's visit, then at midnight the daily care,
 * upkeep, reputation and the happy-zoo star; at a month's start the interest and the books; at a year's start the
 * awards. Rewards for what happened (births) and goals follow.
 * @param {import('./state.js').WorldState} state
 * @returns {object[]} events, in order
 */
export function runHour(state, hour) {
  // A new market week stores its level and tutorial before anything this hour changes them (market.js).
  rollMarket(state, hour * MINUTES_PER_HOUR);
  const events = tickHour(state, hour);
  const gentle = tutorialGentle(state);
  // Animals get out through broken fences (escapes.js, PRD §13.2).
  events.push(...escapesHour(state, hour, gentle));
  // Staff work their shift through the same chores as the keeper (staff.js); guards and vets catch animals on the
  // loose; then the visitors come (visitors.js).
  events.push(...staffHour(state, hour));
  events.push(...staffCatch(state, hour, onShift, (m) => zoneOf(state, m).map((p) => p.id)));
  events.push(...hourEconomy(state, hour));
  // The welfare inspector (inspection.js, PRD §13.3).
  const arrives = gentle ? null : inspectorArrives(state, hour);
  if (arrives) events.push(arrives);
  events.push(...inspectionHour(state, hour, gentle));
  if (hour % HOURS_PER_DAY === 0) {
    const day = hour / HOURS_PER_DAY;
    events.push(...tickDay(state, day));
    events.push(...dayEconomy(state, day));
    if (day % DAYS_PER_MONTH === 0) events.push(...monthEconomy(state, day / DAYS_PER_MONTH));
    if (day % DAYS_PER_YEAR === 0) events.push(...yearAwards(state, day / DAYS_PER_YEAR));
  }
  events.push(...rewardEvents(state, events));
  events.push(...checkProgress(state, hour * MINUTES_PER_HOUR, hour % HOURS_PER_DAY === 0));
  return events;
}

/**
 * The tutorial's steps, the goals and (daily, or when asked) the achievements. Cheap enough to run after every
 * action and every frame while the tutorial runs.
 */
export function checkProgress(state, minute = state.clock.minute, achievements = true) {
  const events = [...tickTutorial(state, minute), ...checkGoals(state, minute)];
  if (achievements) events.push(...checkAchievements(state, minute));
  return events;
}

/** Runs the zoo forward `hours` in-game hours (tests, the dev helpers and the simulation). */
export function runHours(state, hours) {
  const events = [];
  const start = Math.floor(state.clock.minute / MINUTES_PER_HOUR);
  for (let h = start + 1; h <= start + hours; h++) {
    state.clock.minute = h * MINUTES_PER_HOUR;
    events.push(...runHour(state, h));
  }
  return events;
}

export { fillGoals };
