// Alerts and warning icons (PRD §6.2, §15.2), derived from the state. Alerts warn before things become critical
// ("Leo will be hungry in 1 day"); each points at an enclosure (and an animal) so tapping it quick-travels there.
// Warning icons float over animals and enclosures, one shape per kind (the approved icons).

import { CARE, NEEDS } from '../data/animals.js';
import { dailyNeed, enclosuresOf } from './care.js';
import { drivers, feltTemperature, placementOf } from './needs.js';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from './time.js';
import { isHouse, wearsKit } from './enclosure.js';
import { workloadOf } from './staff.js';

/**
 * @typedef {{ id: string, kind: string, level: 'warn' | 'critical', key: string,
 *   params: Record<string, string | number>, enclosure: number | null, animal?: number }} Alert
 *   `kind` is a warning icon kind (hunger, thirst, health, happiness, dirt, fence, temperature, escape, info). Params name
 *   animals by id (`animal`) and foods, species and illnesses by id; the UI turns them into words.
 */

const level = (v, [warn, critical]) => (v <= critical ? 'critical' : v < warn ? 'warn' : null);

/** Every alert, critical ones first, then by enclosure. */
export function alertsOf(state, minute) {
  /** @type {Alert[]} */
  const out = [];
  const add = (a) => out.push(a);
  const W = CARE.warn;

  for (const a of state.animals) {
    const p = placementOf(state, a.enclosure);
    if (!p) continue;
    const n = NEEDS[a.species];
    const base = { enclosure: p.id, animal: a.id };
    // On the loose (PRD §13.2): catch it, or for a dangerous one a guard or the vet with a tranquilliser.
    if (a.escape) {
      const called = state.vetCalls.some((c) => c.animal === a.id && c.kind === 'tranquilliser');
      const key = n.contact === 'dangerous' ? (called ? 'alert.escapedVet' : 'alert.escapedDangerous') : 'alert.escaped';
      add({ ...base, id: `escape:${a.id}`, kind: 'escape', level: 'critical', key, params: { animal: a.id } });
    }
    const s = a.stats;
    // Hunger: now, or within a day when the feeder has nothing left for it.
    const hungry = level(s.food, W.food);
    if (hungry) add({ ...base, id: `hungry:${a.id}`, kind: 'hunger', level: hungry, key: 'alert.hungry', params: { animal: a.id } });
    else if (!(p.care.feeder[n.food] > 0)) {
      const hours = (s.food - W.food[0]) / CARE.hungerPerHour;
      if (hours < 24) add({ ...base, id: `hungry:${a.id}`, kind: 'hunger', level: 'warn', key: 'alert.hungrySoon', params: { animal: a.id, count: Math.max(1, Math.ceil(hours / 24)) } });
    }
    const thirsty = level(s.water, W.water);
    if (thirsty) add({ ...base, id: `thirsty:${a.id}`, kind: 'thirst', level: thirsty, key: 'alert.thirsty', params: { animal: a.id } });
    if (a.illness) {
      const ill = a.illness;
      add({ ...base, id: `ill:${a.id}`, kind: 'health', level: ill.severity === 'mild' ? 'warn' : 'critical', key: 'alert.ill', params: { animal: a.id, illness: ill.id, severity: ill.severity } });
      if (ill.nextCheck != null && ill.nextCheck - minute < MINUTES_PER_DAY / 4 && !state.vetCalls.some((c) => c.animal === a.id && c.kind !== 'tranquilliser')) {
        add({ ...base, id: `check:${a.id}`, kind: 'health', level: 'warn', key: 'alert.checkDue', params: { animal: a.id } });
      }
    } else {
      const weak = level(s.health, W.health);
      if (weak === 'critical') add({ ...base, id: `weak:${a.id}`, kind: 'health', level: weak, key: 'alert.weak', params: { animal: a.id } });
    }
    const sad = level(s.happiness, W.happiness);
    if (sad) add({ ...base, id: `sad:${a.id}`, kind: 'happiness', level: sad, key: 'alert.unhappy', params: { animal: a.id } });
    if (a.pregnancy && a.pregnancy.due - minute <= MINUTES_PER_DAY) {
      add({ ...base, id: `due:${a.id}`, kind: 'info', level: 'warn', key: 'alert.due', params: { animal: a.id, count: 1 } });
    }
  }

  for (const p of enclosuresOf(state)) {
    const care = p.care;
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    const base = { enclosure: p.id };
    if (residents.length) {
      // The feeder: empty for some food the residents eat.
      const need = dailyNeed(state, p);
      const empty = Object.keys(need).find((f) => !(care.feeder[f] > 0));
      if (empty) add({ ...base, id: `feeder:${p.id}`, kind: 'hunger', level: 'warn', key: 'alert.feederEmpty', params: { food: empty } });
      if (care.water <= 0) add({ ...base, id: `water:${p.id}`, kind: 'thirst', level: 'warn', key: 'alert.waterEmpty', params: {} });
      const murky = level(care.waterQuality, W.waterQuality);
      if (murky) add({ ...base, id: `murky:${p.id}`, kind: 'thirst', level: murky, key: 'alert.waterDirty', params: {} });
      // Too small, too hot, too cold: once per species.
      for (const sp of new Set(residents.map((a) => a.species))) {
        const a = residents.find((r) => r.species === sp);
        const space = drivers(state, a, minute).find((d) => d.id === 'space');
        if (space.score < 100) add({ ...base, id: `small:${p.id}:${sp}`, kind: 'info', level: 'warn', key: 'alert.tooSmall', params: { species: sp, tiles: space.params.tiles } });
        const t = feltTemperature(state, p, sp, minute);
        if (Math.abs(t.off) >= 3) add({ ...base, id: `temp:${p.id}:${sp}`, kind: 'temperature', level: Math.abs(t.off) > CARE.extremeDegrees ? 'critical' : 'warn', key: t.off > 0 ? 'alert.tooHot' : 'alert.tooCold', params: { species: sp } });
      }
    }
    const dirty = level(care.cleanliness, W.cleanliness);
    if (dirty) add({ ...base, id: `dirty:${p.id}`, kind: 'dirt', level: dirty, key: 'alert.dirty', params: { percent: Math.round(care.cleanliness) } });
    else if (care.poop.length >= 6) add({ ...base, id: `poop:${p.id}`, kind: 'dirt', level: 'warn', key: 'alert.poop', params: { count: care.poop.length } });
    if (care.broken) add({ ...base, id: `fence:${p.id}`, kind: 'fence', level: 'critical', key: residents.length && !isHouse(p) ? 'alert.fenceBrokenOut' : 'alert.fenceBroken', params: {} });
    else if (care.fence < W.fence[0]) add({ ...base, id: `fence:${p.id}`, kind: 'fence', level: 'warn', key: 'alert.fenceWearing', params: {} });
    // The equipment (PRD §9): worn, it gives the animals less; broken, nothing. Same repair icon as the fence.
    const kit = care.kit ?? 100;
    if (residents.length && wearsKit(state, p) && kit < W.kit[0]) {
      add({ ...base, id: `kit:${p.id}`, kind: 'fence', level: kit <= W.kit[1] ? 'critical' : 'warn', key: kit <= W.kit[1] ? 'alert.kitBroken' : 'alert.kitWearing', params: {} });
    }
    // Vandalism in the last few hours (PRD §9): guards prevent it.
    if (care.vandal != null && minute - care.vandal <= 3 * MINUTES_PER_HOUR) add({ ...base, id: `vandal:${p.id}`, kind: 'info', level: 'warn', key: 'alert.vandalism', params: {} });
  }

  // The storehouse: less than a day's food left for what the zoo eats.
  const zooNeed = {};
  for (const p of enclosuresOf(state)) for (const [f, k] of Object.entries(dailyNeed(state, p))) zooNeed[f] = (zooNeed[f] ?? 0) + k;
  const store = state.placements.find((p) => p.kind === 'storehouse');
  for (const [food, k] of Object.entries(zooNeed)) {
    if ((state.store.food[food] ?? 0) < k) add({ id: `stock:${food}`, kind: 'info', level: 'warn', key: 'alert.stockLow', params: { food }, enclosure: store?.id ?? null });
  }

  // Staff (PRD §9): unpaid staff, and roles with more work than hands (hire hints).
  const unpaid = (state.staff ?? []).filter((m) => m.unpaid).length;
  if (unpaid) add({ id: 'unpaid', kind: 'info', level: 'critical', key: 'alert.unpaid', params: { count: unpaid }, enclosure: null });
  if ((state.staff ?? []).length) {
    for (const w of workloadOf(state)) {
      if (!w.staff || !w.hire) continue;
      add({ id: `workload:${w.role}`, kind: 'info', level: 'warn', key: 'alert.workloadHire', params: { role: w.role, percent: Math.round((w.load ?? 0) * 100), count: w.hire }, enclosure: null });
    }
  }
  // Visitor incidents in the last few hours (PRD §10.3): the animal's details say what happened.
  for (const a of state.animals) {
    if (!a.incident || minute - a.incident.minute > 3 * MINUTES_PER_HOUR) continue;
    add({ id: `incident:${a.id}`, kind: 'info', level: 'warn', key: `alert.incident.${a.incident.kind}`, params: { animal: a.id }, enclosure: a.enclosure, animal: a.id });
  }

  return out.sort((a, b) => Number(b.level === 'critical') - Number(a.level === 'critical'));
}

/**
 * The warning icons that float over the world: per animal its worst warning, per enclosure dirt and the fence.
 * @returns {{ animals: Map<number, { kind: string, level: string }>, enclosures: Map<number, { kind: string, level: string }[]> }}
 */
export function warningsOf(state, minute, alerts = alertsOf(state, minute)) {
  const animals = new Map();
  const enclosures = new Map();
  const rank = (w) => (w.level === 'critical' ? 2 : 1);
  for (const al of alerts) {
    if (al.kind === 'info') continue;
    if (al.animal != null) {
      const cur = animals.get(al.animal);
      if (!cur || rank(al) > rank(cur)) animals.set(al.animal, { kind: al.kind, level: al.level });
    } else if (al.enclosure != null && (al.kind === 'dirt' || al.kind === 'fence' || al.kind === 'thirst' || al.kind === 'hunger')) {
      const list = enclosures.get(al.enclosure) ?? [];
      if (!list.some((w) => w.kind === al.kind)) list.push({ kind: al.kind, level: al.level });
      enclosures.set(al.enclosure, list);
    }
  }
  return { animals, enclosures };
}
