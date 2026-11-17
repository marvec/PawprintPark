// View models for the game's UI: plain data from the world state for the HUD and the screens. Pure, so the HUD's
// numbers are tested without a DOM. Level, XP, reputation and the weather are placeholders until their systems
// arrive (milestones 6 and 9); the temperature follows the months (core/time.js).

import { warningsOf } from '../core/alerts.js';
import { ageYears, compatibilityLists, familyOf, lifeStage } from '../core/animals.js';
import { relativesNearby } from '../core/breeding.js';
import { feederStatus, freshness } from '../core/care.js';
import { careBy } from '../core/chores.js';
import { areaOf, frameOf, groundOf, headOf, isHouse, kitOf, partsOf, slotsOf } from '../core/enclosure.js';
import { canCallVet, canMedicate } from '../core/illness.js';
import { drivers, feltTemperature } from '../core/needs.js';
import { checkEquipment, upgradeCost } from '../core/shop.js';
import { EQUIPMENT, FOODS, MEDICINES, NEEDS } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { speciesName } from './widgets.js';
import { enclosureCost, enclosureNumber, plotCost, shortOf, SIZES, V1_BIOMES } from '../core/build.js';
import { buyablePlots } from '../core/plots.js';
import { calendarOf, isNight, START_MINUTE, temperatureAt } from '../core/time.js';

/** XP from a level to the next, as in the mockup's curve (economy.md §5): 30 × level^1.55. */
export const xpToNext = (level) => Math.round(30 * level ** 1.55);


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
    temperature: Math.round(temperatureAt(state.clock.minute)),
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

// ---- Animals and care (milestone 5) -------------------------------------------------------------------------------

/** What to call an animal: its name, or its species until it has one. */
export const animalName = (ctx, a) => a?.name ?? (a ? speciesName(ctx, a.species) : '');

/** An enclosure as `placeName` names it ("Farmyard 1"; a joined part by its enclosure), or a building. */
export function placeOf(state, id) {
  const p = headOf(state, state.placements.find((q) => q.id === id));
  if (!p) return null;
  return p.kind === 'enclosure' ? { biome: p.biome, n: enclosureNumber(state, p.id) } : { building: p.kind };
}

/** Alert params in words: animals by name, foods, species, illnesses and severities translated. */
export function alertText(ctx, state, al) {
  const params = { ...al.params };
  if (params.animal != null) params.name = animalName(ctx, state.animals.find((a) => a.id === params.animal));
  if (params.species) params.species = speciesName(ctx, params.species);
  if (params.food) params.food = ctx.t(`food.${params.food}`);
  if (params.illness) params.illness = ctx.t(`illness.${params.illness}`);
  if (params.severity) params.severity = ctx.t(`severity.${params.severity}`);
  return ctx.t(al.key, params);
}

/** The alert feed's rows, newest worry first within each level. */
export function alertRows(ctx, session) {
  const st = session.state;
  return session.alerts.map((al) => ({
    id: al.id,
    kind: al.kind,
    level: al.level,
    text: alertText(ctx, st, al),
    place: placeOf(st, al.enclosure),
    ago: Math.max(0, Math.round(st.clock.minute - session.alertSince(al.id))),
  }));
}

/**
 * The animal details panel (PRD §6.3).
 * @param {ReturnType<typeof import('../core/session.js').createSession>} session
 */
export function animalModel(ctx, session, id) {
  const st = session.state;
  const minute = st.clock.minute;
  const a = st.animals.find((b) => b.id === id);
  if (!a) return null;
  const n = NEEDS[a.species];
  const fam = familyOf(st, a);
  const person = (b) => (b ? { id: b.id, name: animalName(ctx, b), sex: b.sex, alive: st.animals.includes(b) } : null);
  const here = session.here()?.id === a.enclosure;
  const chores = here || session.chores().some((c) => c.animal === a.id) ? session.chores().filter((c) => c.animal === a.id) : [];
  const care = ['pet', 'brush', 'treat'].map((kind) => {
    const c = chores.find((x) => x.kind === kind);
    const by = careBy(n, kind, true, kitOf(st, st.placements.find((p) => p.id === a.enclosure)).includes('chute'));
    return { kind, possible: !!by, chute: by === 'chute', chore: c ?? null };
  });
  const ill = a.illness;
  const call = st.vetCalls.find((c) => c.animal === a.id);
  const vet = canCallVet(st, a);
  const med = ill ? canMedicate(st, a) : null;
  return {
    id: a.id,
    name: animalName(ctx, a),
    named: !!a.name,
    species: a.species,
    sex: a.sex,
    ageYears: Math.floor(ageYears(a, minute)),
    stage: lifeStage(a, minute),
    place: placeOf(st, a.enclosure),
    enclosure: a.enclosure,
    here,
    stats: Object.fromEntries(Object.entries(a.stats).map(([k, v]) => [k, Math.round(v)])),
    drivers: drivers(st, a, minute),
    traits: a.traits,
    origin: a.origin,
    inbred: a.inbred,
    illness: ill ? { id: ill.id, severity: ill.severity, nextCheckHours: ill.nextCheck == null ? null : Math.ceil((ill.nextCheck - minute) / 60) } : null,
    medicine: med ? { ok: med.ok, reason: med.reason ?? null, id: med.medicine ?? null, chore: chores.find((c) => c.kind === 'medicine') ?? null } : null,
    vet: { ok: vet.ok, reason: vet.ok ? null : vet.reason, cost: vet.cost, arriveHours: call ? Math.max(1, Math.ceil((call.arrive - minute) / 60)) : null },
    history: [...a.history].reverse().map((h) => ({ ...h, daysAgo: Math.floor((minute - h.minute) / 1440) })),
    breeding: {
      allowed: a.breeding,
      pregnant: !!a.pregnancy,
      dueDays: a.pregnancy ? Math.max(1, Math.ceil((a.pregnancy.due - minute) / 1440)) : 0,
      litter: n.litter,
    },
    family: {
      mother: person(fam.mother),
      father: person(fam.father),
      mate: person(fam.mate),
      siblings: fam.siblings.map(person),
      children: fam.children.map(person),
    },
    relatives: relativesNearby(st, a).map((b) => animalName(ctx, b)),
    compatibility: compatibilityLists(a.species),
    care,
  };
}

/**
 * The enclosure panel: its animals, care, equipment and habitat level. A joined enclosure shows as one, with its
 * parts and its whole ground (in m²).
 */
export function enclosureModel(ctx, session, partId) {
  const st = session.state;
  const p = headOf(st, st.placements.find((q) => q.id === partId));
  if (!p || p.kind !== 'enclosure') return null;
  const id = p.id;
  const parts = partsOf(st, p);
  const minute = st.clock.minute;
  const warn = warningsOf(st, minute, session.alerts);
  const residents = st.animals.filter((a) => a.enclosure === id).map((a) => ({ id: a.id, name: animalName(ctx, a), species: a.species, sex: a.sex, stage: lifeStage(a, minute), warn: warn.animals.get(a.id) ?? null, happiness: Math.round(a.stats.happiness) }));
  const cost = upgradeCost(st, p);
  const sp = residents[0]?.species;
  // A tile is 2 m across.
  const m2 = (tiles) => tiles * 4;
  return {
    id,
    place: placeOf(st, id),
    biome: p.biome,
    parts: parts.map((q) => ({ id: q.id, size: q.size, area: m2(areaOf(q)) })),
    area: m2(groundOf(st, p)),
    residents,
    care: {
      cleanliness: Math.round(p.care.cleanliness),
      poop: p.care.poop.length,
      water: Math.round(p.care.water),
      waterQuality: Math.round(p.care.waterQuality),
      fence: Math.round(p.care.fence),
      broken: p.care.broken,
      feeder: feederStatus(st, p),
      freshness: freshness(p.care, minute),
    },
    equipment: kitOf(st, p),
    slots: slotsOf(st, p),
    house: isHouse(p),
    upgrade: { level: p.upgrade ?? 0, cost, short: cost != null && st.coins < cost },
    temperature: sp ? Math.round(feltTemperature(st, p, sp, minute).felt) : null,
    here: session.here()?.id === id,
  };
}

/** Quick-travel's list (PRD §4): every enclosure and the storehouse, with its worst warning and how far it is. */
export function travelRows(session) {
  const st = session.state;
  const k = st.keeper;
  const warn = warningsOf(st, st.clock.minute, session.alerts);
  return st.placements
    .filter((p) => (p.kind === 'enclosure' && p.joined == null) || p.kind === 'storehouse')
    .map((p) => {
      const f = frameOf(p);
      const worst = [...(warn.enclosures.get(p.id) ?? []), ...st.animals.filter((a) => a.enclosure === p.id).map((a) => warn.animals.get(a.id)).filter(Boolean)].sort((x, y) => Number(y.level === 'critical') - Number(x.level === 'critical'))[0];
      return { id: p.id, place: placeOf(st, p.id), building: p.kind !== 'enclosure', warn: worst?.kind ?? null, level: worst?.level ?? null, metres: Math.round(Math.hypot(f.cx - k.x, f.cz - k.z) * 2) };
    })
    .sort((a, b) => Number(!!b.warn) - Number(!!a.warn) || a.metres - b.metres);
}

/** The shop's Food, Medicine and Equipment sections. */
export function careShopModel(state, enclosureId) {
  const zooNeed = {};
  for (const a of state.animals) zooNeed[NEEDS[a.species].food] = (zooNeed[NEEDS[a.species].food] ?? 0) + NEEDS[a.species].portions;
  const p = headOf(state, state.placements.find((q) => q.id === enclosureId && q.kind === 'enclosure') ?? null);
  return {
    coins: state.coins,
    stars: state.stars,
    bulk: ECONOMY.foodBulk,
    food: FOODS.map((id) => ({ id, price: ECONOMY.foodPrices[id], stock: state.store.food[id] ?? 0, perDay: zooNeed[id] ?? 0 })),
    medicine: MEDICINES.map((id) => ({ id, price: ECONOMY.medicinePrice, stock: state.store.medicine[id] ?? 0 })),
    enclosure: p ? { id: p.id, place: placeOf(state, p.id) } : null,
    equipment: EQUIPMENT.map((id) => {
      const check = p ? checkEquipment(state, p, id) : { ok: false, reason: 'pick', cost: ECONOMY.equipmentPrices[id] };
      return { id, price: ECONOMY.equipmentPrices[id], ok: check.ok, reason: check.ok ? null : check.reason };
    }),
  };
}
