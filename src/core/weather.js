// Seasons and weather (PRD §13.4). The seasons drive the temperature (time.js: monthly means and a daily swing); the
// weather is one kind a day (sun, rain, snow or a heat wave) from the zoo's seed, so the same zoo always gets the same
// weather. It shifts the temperature the animals feel and changes how many visitors come (economy.js).

import { WEATHER } from '../data/world.js';
import { createRng, hashString } from './rng.js';
import { DAYS_PER_MONTH, MINUTES_PER_DAY, MONTH_TEMPS, MONTHS_PER_YEAR, temperatureAt } from './time.js';

export const WEATHER_KINDS = /** @type {const} */ (['sun', 'rain', 'snow', 'heat']);

/** The month (0–11) of an absolute day index. */
const monthOfDay = (day) => Math.floor(day / DAYS_PER_MONTH) % MONTHS_PER_YEAR;

/**
 * The weather on a day (absolute day index) from the seed: a heat wave spell in summer, else rain or, in the cold
 * months, snow, else sun.
 * @returns {typeof WEATHER_KINDS[number]}
 */
export function weatherOn(seed, day) {
  const month = monthOfDay(day);
  const spell = Math.floor(day / WEATHER.heatSpell);
  // A heat wave lasts its whole spell, in the month the spell starts in.
  const spellMonth = monthOfDay(spell * WEATHER.heatSpell);
  if (createRng(hashString(`${seed}:heat:${spell}`)).next() < WEATHER.heat[spellMonth]) return 'heat';
  const r = createRng(hashString(`${seed}:weather:${day}`)).next();
  // Too warm for snow: its odds turn to sun, so the rain's odds stay WEATHER.rain[month].
  const snow = MONTH_TEMPS[month] <= WEATHER.snowBelow ? WEATHER.snow[month] : 0;
  if (r < snow) return 'snow';
  if (r < snow + WEATHER.rain[month]) return 'rain';
  return 'sun';
}

/**
 * Today's weather in a zoo: a debug override for its day (`flags.weather`), or the seed's.
 * @returns {typeof WEATHER_KINDS[number]}
 */
export function weatherAt(state, minute = state.clock.minute) {
  const day = Math.floor(minute / MINUTES_PER_DAY);
  const forced = state.flags?.weather;
  if (forced && forced.day === day && WEATHER_KINDS.includes(forced.id)) return forced.id;
  return weatherOn(state.seed, day);
}

/** Forces today's weather (dev helper; it lasts until midnight). */
export function forceWeather(state, id, minute = state.clock.minute) {
  if (!WEATHER_KINDS.includes(id)) return { ok: false, reason: 'unknown' };
  state.flags.weather = { id, day: Math.floor(minute / MINUTES_PER_DAY) };
  return { ok: true, weather: id };
}

/** The outdoor temperature (°C): the season's and the hour's (time.js), shifted by the weather. */
export function outdoorTemperature(state, minute = state.clock.minute) {
  return Math.round((temperatureAt(minute) + WEATHER.temp[weatherAt(state, minute)]) * 10) / 10;
}

/** Whether it's raining or snowing (animals without a shelter feel colder). */
export const isWet = (weather) => weather === 'rain' || weather === 'snow';
