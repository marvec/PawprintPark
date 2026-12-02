// Species needs and soft scoring (PRD §6.1, §6.2): each need scores 0–100 and feeds happiness. A mismatch makes an
// animal unhappy but never blocks anything; the details panel shows what's missing from each driver's note.

import { BIOME_CLIMATE, CARE, EQUIPMENT_TEMP, NEEDS } from '../data/animals.js';
import { SPECIES_BY_ID } from '../data/species.js';
import { groundOf, kitOf, poolIn } from './enclosure.js';
import { isWet, outdoorTemperature, weatherAt } from './weather.js';
import { WEATHER } from '../data/world.js';
import { isHouse } from './enclosure.js';

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

/** The enclosure a placement id names. */
export const placementOf = (state, id) => state.placements.find((p) => p.id === id) ?? null;
/** The animals living in an enclosure. */
export const residentsOf = (state, id) => state.animals.filter((a) => a.enclosure === id);

/**
 * The temperature an animal feels in an enclosure (PRD §13.4): the season's and the weather's outside (weather.js),
 * shifted by the biome (or a house's fixed warmth); rain and snow chill animals without a shelter. Then heaters,
 * coolers, shelters and pools move it toward the species' comfort range (in any part of a joined enclosure).
 * @returns {{ outside: number, felt: number, off: number, wet: boolean }} `off`: degrees above (+) or below (−) comfort;
 *   `wet`: rain or snow without a shelter
 */
export function feltTemperature(state, p, species, minute) {
  const climate = BIOME_CLIMATE[p.biome] ?? {};
  const outside = climate.fixed ?? outdoorTemperature(state, minute) + (climate.offset ?? 0);
  const [lo, hi] = NEEDS[species].temp;
  const kit = kitOf(state, p);
  const wet = climate.fixed == null && !isHouse(p) && isWet(weatherAt(state, minute)) && !kit.includes('shelter');
  let felt = wet ? outside - WEATHER.wetChill : outside;
  if (felt < lo) {
    const warm = kit.reduce((s, e) => s + (EQUIPMENT_TEMP[e]?.warm ?? 0), 0);
    felt = Math.min(lo, felt + warm);
  } else if (felt > hi) {
    const cool = kit.reduce((s, e) => s + (EQUIPMENT_TEMP[e]?.cool ?? 0), 0) + (poolIn(state, p) && !kit.includes('pool') ? EQUIPMENT_TEMP.pool.cool : 0);
    felt = Math.max(hi, felt - cool);
  }
  const off = felt < lo ? felt - lo : felt > hi ? felt - hi : 0;
  return { outside, felt, off: Math.round(off * 10) / 10, wet };
}

/**
 * The happiness drivers of one animal, each 0–100 with a note (a strings key and its params) when something is
 * missing.
 * @returns {{ id: string, score: number, note?: string, params?: Record<string, string | number> }[]}
 */
export function drivers(state, a, minute) {
  const p = placementOf(state, a.enclosure);
  const n = NEEDS[a.species];
  const out = [];
  if (!p) return out;
  const residents = residentsOf(state, p.id);
  const traits = a.traits ?? [];
  const kit = kitOf(state, p);

  // Space: everyone's needs against the ground there is (all of a joined enclosure), so overcrowding hurts the whole
  // enclosure (PRD §6.6).
  const area = groundOf(state, p);
  const needed = residents.reduce((s, r) => s + NEEDS[r.species].space, 0);
  const space = needed <= area ? 100 : Math.round(100 * (area / needed) ** 1.5);
  out.push(space < 100 ? { id: 'space', score: space, note: 'driver.space.short', params: { tiles: Math.ceil(needed - area) } } : { id: 'space', score: 100 });

  // Habitat: the right biome.
  const home = SPECIES_BY_ID[a.species].biome;
  out.push(home === p.biome ? { id: 'biome', score: 100 } : { id: 'biome', score: 35, note: 'driver.biome.wrong', params: { biome: home } });

  // Group: enough of its own kind, but not too many.
  const kin = residents.filter((r) => r.species === a.species).length;
  const [min, max] = n.group;
  const k = traits.includes('social') ? 1.5 : traits.includes('shy') ? 0.5 : 1;
  if (kin < min) out.push({ id: 'social', score: Math.round(clamp(100 - (60 * k * (min - kin)) / min)), note: 'driver.social.few', params: { count: min } });
  else if (kin > max) out.push({ id: 'social', score: Math.round(clamp(100 - 12 * (kin - max))), note: 'driver.social.many', params: { count: max } });
  else out.push({ id: 'social', score: 100 });

  // Enrichment: the equipment it enjoys, plus a little per habitat level. Worn equipment gives less, broken none
  // (PRD §9); a biome's own pool doesn't wear.
  const natural = (e) => e === 'pool' && !kit.includes('pool') && poolIn(state, p);
  const missing = n.enrichment.filter((e) => !(kit.includes(e) || natural(e)));
  const base = traits.includes('playful') || traits.includes('curious') ? 35 : traits.includes('lazy') ? 55 : 45;
  const condition = kitCondition(p.care);
  const have = n.enrichment.filter((e) => !missing.includes(e)).reduce((s, e) => s + (natural(e) ? 1 : condition), 0);
  const enrich = Math.round(clamp(base + ((100 - base) * have) / n.enrichment.length + 5 * (p.upgrade ?? 0)));
  const worn = condition < 1 && have < n.enrichment.length - missing.length;
  out.push(
    missing.length ? { id: 'enrichment', score: enrich, note: 'driver.enrichment.missing', params: { item: missing[0] } }
    : worn ? { id: 'enrichment', score: enrich, note: (p.care.kit ?? 100) <= 0 ? 'driver.enrichment.broken' : 'driver.enrichment.worn' }
    : { id: 'enrichment', score: enrich },
  );

  // Cleanliness.
  const clean = Math.round(p.care.cleanliness);
  out.push(clean < 70 ? { id: 'cleanliness', score: clean, note: 'driver.cleanliness.dirty', params: { piles: p.care.poop.length } } : { id: 'cleanliness', score: clean });

  // Temperature.
  const t = feltTemperature(state, p, a.species, minute);
  const temp = Math.round(clamp(100 - 9 * Math.abs(t.off)));
  out.push(t.off === 0 ? { id: 'temperature', score: 100 } : { id: 'temperature', score: temp, note: t.off > 0 ? 'driver.temperature.hot' : 'driver.temperature.cold', params: { degrees: Math.ceil(Math.abs(t.off)) } });

  // Swimmers need a pool, and its water clean.
  if (n.water === 'swim') {
    if (!poolIn(state, p)) out.push({ id: 'water', score: 20, note: 'driver.water.pool' });
    else {
      const q = Math.round(clamp(40 + p.care.waterQuality * 0.6));
      out.push(q < 70 ? { id: 'water', score: q, note: 'driver.water.dirty' } : { id: 'water', score: q });
    }
  }

  // Visitors (PRD §6.2): noise and crowding, from the crowd in the park now (none at night or when closed).
  out.push(visitorsDriver(state, traits));

  // Personality.
  let pers = 85;
  if (traits.includes('grumpy')) pers -= 20;
  if (traits.includes('playful') && kit.includes('toy')) pers += 10;
  if (traits.includes('lazy') && kit.includes('shelter')) pers += 10;
  out.push({ id: 'personality', score: clamp(pers) });

  // Petting, brushing and treats in the last day.
  const last = Math.max(a.care?.pet ?? -Infinity, a.care?.brush ?? -Infinity, a.care?.treat ?? -Infinity);
  out.push(minute - last < CARE.careDriverHours * 60 ? { id: 'treat', score: 100, note: 'driver.treat.recent' } : { id: 'treat', score: 60 });
  return out;
}

/** What the equipment's condition leaves of its enrichment (PRD §9): all of it down to worn, then less, broken none. */
export const kitCondition = (care) => Math.min(1, Math.max(0, (care.kit ?? 100) / CARE.kitWornBelow));

/** Enclosures with animals at home, for spreading the crowd over the viewing areas. */
const occupied = (state) => {
  const homes = new Set();
  for (const a of state.animals) if (!a.escape) homes.add(a.enclosure);
  return Math.max(1, homes.size);
};

/**
 * The visitors driver (PRD §6.2): the crowd in the park spread over the enclosures with animals, against a
 * comfortable number. Shy animals mind it twice as much and mind people at all; curious and social ones half as much.
 * Calm with nobody in (the night, a closed zoo).
 * @returns {{ id: 'visitors', score: number, note?: string }}
 */
export function visitorsDriver(state, traits = []) {
  const inPark = state.crowd?.inPark ?? 0;
  if (!(inPark > 0)) return { id: 'visitors', score: CARE.visitorsCalm };
  const shy = traits.includes('shy');
  const mind = shy ? 2 : traits.includes('curious') || traits.includes('social') ? 0.5 : 1;
  const ratio = inPark / occupied(state) / CARE.visitorsComfort;
  const crowding = Math.min(CARE.visitorsMaxCut, CARE.visitorsCrowding * mind * Math.max(0, ratio - 1));
  const score = Math.round(clamp(CARE.visitorsCalm - crowding - (shy ? CARE.visitorsShy : 0)));
  if (crowding >= 5) return { id: 'visitors', score, note: 'driver.visitors.crowded' };
  if (shy) return { id: 'visitors', score, note: 'driver.visitors.shy' };
  return { id: 'visitors', score };
}

/**
 * Where happiness is heading: the weighted drivers, minus hunger, thirst, poor health and illness.
 */
export function happinessTarget(state, a, minute, list = drivers(state, a, minute)) {
  let sum = 0;
  let weight = 0;
  for (const d of list) {
    const w = CARE.weights[d.id] ?? 1;
    sum += d.score * w;
    weight += w;
  }
  let target = weight ? sum / weight : 50;
  const s = a.stats;
  if (s.food < 40) target -= (40 - s.food) * 0.6;
  if (s.water < 40) target -= (40 - s.water) * 0.6;
  if (s.health < 60) target -= (60 - s.health) * 0.4;
  if (a.illness?.severity === 'serious') target -= 10;
  if (a.illness?.severity === 'critical') target -= 20;
  // On the loose (PRD §13.2): frightened, away from home.
  if (a.escape) target -= CARE.escapeStress;
  return clamp(target);
}
