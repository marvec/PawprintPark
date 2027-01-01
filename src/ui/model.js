// View models for the game's UI: plain data from the world state for the HUD and the screens. Pure, so the HUD's
// numbers are tested without a DOM. The HUD's weather and temperature come from the season and the day's weather
// (core/weather.js).

import { warningsOf } from '../core/alerts.js';
import { ageYears, compatibilityLists, familyOf, lifeStage } from '../core/animals.js';
import { relativesNearby } from '../core/breeding.js';
import { feederStatus, freshness } from '../core/care.js';
import { careBy } from '../core/chores.js';
import { areaOf, frameOf, groundOf, headOf, isHouse, kitOf, partsOf, slotsOf, wearsKit } from '../core/enclosure.js';
import { canCallVet, canMedicate } from '../core/illness.js';
import { drivers, feltTemperature } from '../core/needs.js';
import { checkEquipment, upgradeCost } from '../core/shop.js';
import { EQUIPMENT, FOODS, MEDICINES, NEEDS } from '../data/animals.js';
import { ECONOMY, xpToNext } from '../data/economy.js';
import { speciesName } from './widgets.js';
import { SPECIES } from '../data/species.js';

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((sp) => [sp.id, sp]));
import { enclosureCost, enclosureNumber, plotCost, shortOf, SIZES, V1_BIOMES } from '../core/build.js';
import { buyablePlots } from '../core/plots.js';
import { calendarOf, DAYS_PER_MONTH, isNight, START_MINUTE, temperatureAt } from '../core/time.js';
import {
  appealOf, canFund, fairFee, feeNeglect, loanLimit, priceStep, pricePrediction, projectCost, reputationTarget, storeCapacity,
  storeUpgrade, storeUsed, visitorsPerDay, zooFoodNeed,
} from '../core/economy.js';
import { achievementsOf, goalProgress, tutorialActive, tutorialSteps } from '../core/goals.js';
import { bredForSale, canPart, fitOf, marketOf } from '../core/market.js';
import { biomeLevel, equipmentLevel, isUnlocked, progressOf } from '../core/progression.js';
import { total } from '../core/ledger.js';
import { enclosuresOf } from '../core/care.js';
import { isPiece, ownsLandmark, piecePrice } from '../core/build.js';
import { pieceLevel } from '../core/progression.js';
import { canTranquillise, isDangerous } from '../core/escapes.js';
import { seasonalOf } from '../core/holidays.js';
import { outdoorTemperature, weatherAt } from '../core/weather.js';
import { capacityOf, hiringList, hiringWeek, isRoleUnlocked, monthlyWages, nightBeds, ROLES, roleLevel, workloadOf } from '../core/staff.js';
import { ATTRACTION_KINDS, countKinds, salesPrediction, STAND_KINDS, standStep, ticketStep, visitorMood } from '../core/visitors.js';
import { kindsOf } from '../data/world.js';
import { AREA_COLORS, AREA_MAX, areaOfStaff, areasOf, findArea, staffInArea } from '../core/areas.js';
import { MINUTES_PER_DAY } from '../core/time.js';

export { xpToNext };


/** What the HUD shows. At the level cap the XP bar stays full. */
export function hudModel(state) {
  const level = state.level ?? 1;
  const cap = level >= ECONOMY.levelCap;
  return {
    name: state.name,
    level,
    xp: cap ? xpToNext(level) : Math.floor(state.xp ?? 0),
    xpNext: xpToNext(level),
    coins: Math.round(state.coins),
    stars: state.stars,
    reputation: Math.round(state.reputation ?? 50),
    minute: state.clock.minute,
    speed: state.clock.speed,
    // A clear night shows the moon.
    weather: weatherAt(state) === 'sun' && isNight(state.clock.minute) ? 'moon' : weatherAt(state),
    weatherId: weatherAt(state),
    temperature: Math.round(outdoorTemperature(state)),
  };
}

/** Days since the zoo opened, from 1 (the slot picker's "Day 3"). */
export const dayOfPlay = (state) => calendarOf(state.clock.minute).dayIndex - calendarOf(START_MINUTE).dayIndex + 1;

/** The shop's Enclosures section for a biome; biomes still locked carry their level. */
export function shopModel(state, biome) {
  const plot = plotCost(state);
  return {
    biome,
    biomes: V1_BIOMES,
    biomeLocks: Object.fromEntries(V1_BIOMES.filter((b) => !isUnlocked(state, 'biome', b)).map((b) => [b, biomeLevel(b)])),
    coins: Math.round(state.coins),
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

/**
 * The overview's badges (PRD §17.1): one per enclosure with animals, with its most numerous species, the animal
 * count and its warnings (the enclosure's and its animals', one per kind, critical first, at most three).
 * @param {import('../core/alerts.js').Alert[]} [alerts]
 * @returns {{ id: number, species: string, count: number, warnings: { kind: string, level: string }[] }[]}
 */
export function badgesModel(state, minute = state.clock.minute, alerts) {
  const w = warningsOf(state, minute, alerts);
  const out = [];
  for (const p of state.placements) {
    if (p.kind !== 'enclosure' || p.joined != null) continue;
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    if (!residents.length) continue;
    const bySpecies = new Map();
    for (const a of residents) bySpecies.set(a.species, (bySpecies.get(a.species) ?? 0) + 1);
    const species = [...bySpecies.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0];
    const kinds = new Map();
    const add = (x) => {
      const cur = kinds.get(x.kind);
      if (!cur || (x.level === 'critical' && cur.level !== 'critical')) kinds.set(x.kind, { kind: x.kind, level: x.level });
    };
    for (const x of w.enclosures.get(p.id) ?? []) add(x);
    for (const a of residents) if (w.animals.has(a.id)) add(w.animals.get(a.id));
    const warnings = [...kinds.values()].sort((x, y) => Number(y.level === 'critical') - Number(x.level === 'critical')).slice(0, 3);
    out.push({ id: p.id, species, count: residents.length, warnings });
  }
  return out;
}

/** A badge's animal list: the enclosure, its animals with their hunger and worst warning (the approved M3 popover). */
export function badgeListModel(ctx, state, id, minute = state.clock.minute, alerts) {
  const p = headOf(state, state.placements.find((q) => q.id === id));
  if (!p) return null;
  const w = warningsOf(state, minute, alerts);
  const animals = state.animals
    .filter((a) => a.enclosure === p.id)
    .map((a) => ({ id: a.id, name: animalName(ctx, a), species: a.species, sex: a.sex, stage: lifeStage(a, minute), food: Math.round(a.stats.food), warn: w.animals.get(a.id) ?? null }));
  const species = [...new Set(animals.map((a) => a.species))];
  return { id: p.id, place: placeOf(state, p.id), animals, species: species[0] ?? null, count: animals.length, mixed: species.length > 1 };
}

/** Alert params in words: animals by name, foods, species, illnesses and severities translated. */
export function alertText(ctx, state, al) {
  const params = { ...al.params };
  if (params.animal != null) params.name = animalName(ctx, state.animals.find((a) => a.id === params.animal));
  if (params.species) params.species = speciesName(ctx, params.species);
  if (params.food) params.food = ctx.t(`food.${params.food}`);
  if (params.illness) params.illness = ctx.t(`illness.${params.illness}`);
  if (params.severity) params.severity = ctx.t(`severity.${params.severity}`);
  if (params.role) params.role = ctx.t(`role.${params.role}.plural`);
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
  const call = st.vetCalls.find((c) => c.animal === a.id && c.kind !== 'tranquilliser');
  const vet = canCallVet(st, a);
  const med = ill ? canMedicate(st, a) : null;
  return {
    id: a.id,
    name: animalName(ctx, a),
    named: !!a.name,
    species: a.species,
    seed: a.seed,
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
    // On the loose (PRD §13.2): since when, whether it's dangerous, and the vet with a tranquilliser.
    escape: a.escape ? escapeRow(st, a, minute) : null,
    // The last visitor incident (PRD §10.3) for a week, so the details say why the animal is off.
    incident: a.incident && minute - a.incident.minute < 7 * 1440 ? { kind: a.incident.kind, ago: Math.max(0, Math.round(minute - a.incident.minute)) } : null,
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

/** An animal on the loose, for its details: since when, dangerous or not, and the tranquilliser call. */
function escapeRow(st, a, minute) {
  const tr = canTranquillise(st, a);
  const call = st.vetCalls.find((c) => c.animal === a.id && c.kind === 'tranquilliser');
  return {
    since: a.escape.minute,
    minutes: Math.max(0, Math.round(minute - a.escape.minute)),
    dangerous: isDangerous(a.species),
    tranquilliser: { ok: tr.ok, reason: tr.ok ? null : tr.reason, cost: tr.cost, arriveHours: call ? Math.max(1, Math.ceil((call.arrive - minute) / 60)) : null },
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
      // The equipment's condition (PRD §9), when it has any that wears: null otherwise.
      kit: wearsKit(st, p) ? Math.round(p.care.kit ?? 100) : null,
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
    // The enclosures equipment can go into (not the Reptile House), for the section's picker.
    enclosures: enclosuresOf(state)
      .filter((q) => !isHouse(q))
      .map((q) => ({ id: q.id, place: placeOf(state, q.id) })),
    equipment: EQUIPMENT.map((id) => {
      const locked = isUnlocked(state, 'equipment', id) ? 0 : equipmentLevel(id);
      const check = p ? checkEquipment(state, p, id) : { ok: false, reason: 'pick', cost: ECONOMY.equipmentPrices[id] };
      return { id, price: ECONOMY.equipmentPrices[id], ok: check.ok, reason: check.ok ? null : check.reason, locked };
    }),
    store: { used: storeUsed(state), capacity: storeCapacity(state), upgrade: storeUpgrade(state), level: state.level ?? 1 },
  };
}

// ---- Economy and progression (milestone 6) --------------------------------------------------------------------------

/**
 * The shop's Animals section: this week's listings, locked silhouettes, and animals born here that can leave. `forId`:
 * the enclosure the animal is for, when the shop was opened from its panel (Add animals).
 */
export function marketModel(state, forId = null) {
  const m = marketOf(state);
  const forPen = forId == null ? null : headOf(state, state.placements.find((p) => p.id === forId && p.kind === 'enclosure') ?? null);
  return {
    forPlace: forPen ? placeOf(state, forPen.id) : null,
    refreshDays: m.refreshDays,
    coins: Math.round(state.coins),
    listings: m.listings.map((l) => ({ ...l, short: !l.bought && state.coins < l.price })),
    locked: m.locked,
    bred: bredForSale(state),
  };
}

/** Every enclosure with how well a species would fit there, the best first (`except` leaves one out). */
export function placesFor(state, species, except = null) {
  return enclosuresOf(state)
    .filter((p) => p.id !== except)
    .map((p) => {
      const residents = state.animals.filter((a) => a.enclosure === p.id);
      const f = fitOf(state, species, p.id);
      return { id: p.id, place: placeOf(state, p.id), biome: p.biome, fit: f.fit, with: f.with ?? null, species: residents[0]?.species ?? null, count: residents.length };
    })
    .sort((a, b) => Number(a.fit !== 'good') - Number(b.fit !== 'good') || Number(b.species === species) - Number(a.species === species) || a.count - b.count);
}

/** Moving an animal: the enclosures it could go into, and the one picked. */
export function moveModel(ctx, state, id, place = null) {
  const a = state.animals.find((b) => b.id === id);
  if (!a) return null;
  const places = placesFor(state, a.species, a.enclosure);
  const ok = (x) => x.fit !== 'never' && x.fit !== 'house';
  const pick = places.find((x) => x.id === place && ok(x)) ?? places.find(ok) ?? null;
  return { id, name: animalName(ctx, a), species: a.species, places, place: pick?.id ?? null };
}

/**
 * One listing in detail, and the enclosures it could go into with how well it fits there. `place` is the enclosure
 * picked so far; without one the best fit is picked (the empty enclosure during the tutorial).
 */
export function listingModel(state, id, place = null) {
  const l = marketOf(state).listings.find((x) => x.id === id);
  if (!l) return null;
  const n = NEEDS[l.species];
  const places = placesFor(state, l.species);
  const ok = (x) => x.fit !== 'never' && x.fit !== 'house';
  const pick = places.find((x) => x.id === place && ok(x)) ?? places.find(ok) ?? null;
  const species = SPECIES_BY_ID[l.species];
  return {
    ...l,
    biome: species?.biome,
    group: n.group,
    space: n.space,
    newBloodline: !state.animals.some((a) => a.species === l.species && a.origin !== 'market'),
    places,
    place: pick?.id ?? null,
    short: state.coins < l.price,
  };
}

/** Selling or transferring an animal: what it brings, or why it can't leave. */
export function partModel(ctx, state, id, how) {
  const a = state.animals.find((b) => b.id === id);
  if (!a) return null;
  const can = canPart(state, id, state.clock.minute, how);
  return { id, how, name: animalName(ctx, a), species: a.species, ok: can.ok, reason: can.ok ? null : can.reason, price: can.price, stars: can.stars, rep: can.rep };
}

/** The tutorial (while it runs) and the active goals, as the HUD and the goals sheet show them. */
export function goalsModel(state) {
  const level = state.level ?? 1;
  const xp = ECONOMY.goalXp + ECONOMY.goalXpPerLevel * level;
  return {
    tutorial: tutorialActive(state) ? tutorialSteps(state) : null,
    tutorialReward: ECONOMY.tutorialReward,
    active: tutorialActive(state)
      ? []
      : progressOf(state).goals.map((g) => {
          const [have, need] = goalProgress(state, g);
          return { key: `goal.${g.kind}`, params: { ...g.params, count: g.params.count ?? need }, progress: [have, need], stars: g.stars, xp, done: have >= need };
        }),
  };
}

/** The achievements list and the trophies won at the yearly awards. */
export function recordsModel(state) {
  const pr = progressOf(state);
  return {
    achievements: achievementsOf(state).map((a) => ({ id: a.id, have: a.have, count: a.count, earned: a.earned != null })),
    awards: [...pr.awards].reverse(),
    goalsDone: pr.goalsDone,
    zoo: state.name,
  };
}

/**
 * The price sliders (PRD §11.2): the fee and the predicted visitors at each step, against today's; then one slider
 * per stand type built and per attraction built, each with its prediction (how many buy or ride a day) at every step.
 */
export function pricesModel(state) {
  const n = countKinds(state);
  const visitors = visitorsPerDay(state);
  const row = (which, kind, step) => ({ kind, step, steps: salesPrediction(state, which, kind, visitors), count: n[kind] });
  return {
    step: priceStep(state),
    fair: fairFee(state),
    neglect: feeNeglect(state).reasons,
    steps: pricePrediction(state),
    appeal: Math.round(appealOf(state)),
    stands: STAND_KINDS.filter((k) => n[k]).map((k) => row('stands', k, standStep(state, k))),
    tickets: ATTRACTION_KINDS.filter((k) => n[k]).map((k) => row('tickets', k, ticketStep(state, k))),
  };
}

/** Each role's work against its staff's capacity (economy.md §3.3), with the hint and the unit guards and vets use. */
const workload = (state) =>
  workloadOf(state).map((w) => ({ ...w, work: Math.round(w.work), capacity: Math.round(w.capacity), unit: { guard: 'enclosures', vet: 'animals' }[w.role] }));

/**
 * The statistics page (PRD §11.8): the last 12 months' books, the last 4 weeks' visitors, reputation and its drivers,
 * the workload, the food stock and the animals' welfare.
 */
export function statsModel(state) {
  const l = state.ledger;
  const minute = state.clock.minute;
  const monthIndex = Math.floor(calendarOf(minute).dayIndex / DAYS_PER_MONTH);
  // The closed months and this one so far, oldest first.
  const months = [...l.months.map((m) => ({ ...m })), { index: monthIndex, ...l.month, reputation: Math.round(state.reputation), current: true }].slice(-12);
  const rep = reputationTarget(state, minute);
  const need = zooFoodNeed(state);
  const happy = state.animals.filter((a) => a.stats.happiness >= ECONOMY.happyThreshold).length;
  const unhappy = state.animals.filter((a) => a.stats.happiness < 40).length;
  return {
    months: months.map((m) => ({ index: m.index, month: (m.index % 12) + 1, income: m.income, expenses: m.expenses, reputation: m.reputation, current: !!m.current, in: total(m.income), out: total(m.expenses) })),
    days: [...l.days, { day: -1, visitors: l.today.visitors, happiness: null, today: true }].slice(-28),
    reputation: Math.round(state.reputation),
    target: Math.round(rep.target),
    drivers: rep.drivers,
    workload: workload(state),
    visitors: visitorsModel(state),
    food: Object.keys(need).map((id) => ({ id, stock: state.store.food[id] ?? 0, perDay: need[id] })),
    store: { used: storeUsed(state), capacity: storeCapacity(state) },
    welfare: {
      happy,
      ok: state.animals.length - happy - unhappy,
      unhappy,
      sick: state.animals.filter((a) => a.illness).length,
      pregnant: state.animals.filter((a) => a.pregnancy).length,
    },
    loan: { amount: state.loan ?? 0, limit: loanLimit(state), rate: Math.round(ECONOMY.loanInterest * 100), step: ECONOMY.loanStep },
    fee: { step: priceStep(state), fair: fairFee(state) },
    coins: Math.round(state.coins),
  };
}

/** The visitors' mood for the statistics page: happiness, each need, and what spoils it most (PRD §10.2, §11.8). */
export function visitorsModel(state) {
  const m = visitorMood(state);
  return { happiness: m.happiness, needs: m.needs, reasons: m.reasons, litter: m.litter, fear: m.fear, landmarks: m.landmarks, decorations: m.decorations, inPark: state.crowd?.inPark ?? 0 };
}

/**
 * The shop's Facilities or Decorations section (PRD §11.5): each piece with its price, the level it opens at, and
 * whether it's built (landmarks are one of a kind) or the coins are short. Decorations end with the landmarks; during
 * a real-world holiday (PRD §13.5) its decorations come before them, with the holiday's id.
 * @param {'facilities' | 'decorations'} section
 * @param {string | null} [holiday] today's holiday (the session's)
 */
export function piecesModel(state, section, holiday = null) {
  const level = state.level ?? 1;
  const row = (id) => {
    const price = piecePrice(id);
    const owned = ownsLandmark(state, id);
    return { id, price, locked: level < pieceLevel(id) ? pieceLevel(id) : 0, owned, short: !owned && state.coins < price, upkeep: (ECONOMY.facilities[id] ?? ECONOMY.decorations[id] ?? ECONOMY.seasonal[id])?.upkeep ?? 0 };
  };
  if (section === 'facilities') return { facilities: kindsOf('facility').filter(isPiece).map(row), landmarks: [], decorations: [], seasonal: [], holiday: null };
  return { facilities: [], decorations: kindsOf('decoration').map(row), seasonal: holiday ? seasonalOf(holiday).map(row) : [], holiday, landmarks: kindsOf('landmark').map(row) };
}

/** Speed (0.8–1.25) as pips 1–5, like quality. */
export const speedPips = (speed) => Math.max(1, Math.min(5, Math.round(1 + (4 * (speed - ECONOMY.staffSpeed[0])) / (ECONOMY.staffSpeed[1] - ECONOMY.staffSpeed[0]))));

/**
 * The staff screen (PRD §9): this week's candidates, the team with their zones and shifts, the wages and beds, and
 * the workload with its hints.
 */
export function staffModel(state, minute = state.clock.minute) {
  const week = hiringWeek(minute);
  const nextWeek = (week + 1) * ECONOMY.hiringDays * MINUTES_PER_DAY;
  const zoneOf = (m) => (m.zone ? m.zone.map((id) => placeOf(state, id)).filter(Boolean) : null);
  const workArea = (m) => {
    const a = areaOfStaff(state, m);
    return a ? { id: a.id, name: a.name, color: AREA_COLORS[a.color] } : null;
  };
  const person = (m) => ({ id: m.id, role: m.role, name: m.name, quality: m.quality, speed: speedPips(m.speed), wage: m.wage, capacity: Math.round(capacityOf({ ...m, unpaid: 0 })) });
  return {
    refreshDays: Math.max(1, Math.ceil((nextWeek - minute) / MINUTES_PER_DAY)),
    candidates: hiringList(state, minute)
      .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role))
      .map((c) => ({ ...person(c), id: c.id, locked: isRoleUnlocked(state, c.role) ? 0 : roleLevel(c.role), short: state.coins < c.wage })),
    team: (state.staff ?? []).map((m) => ({ ...person(m), zone: zoneOf(m), area: workArea(m), night: m.night, unpaid: !!m.unpaid, done: Math.round(m.done) })),
    wages: monthlyWages(state),
    beds: nightBeds(state),
    nights: (state.staff ?? []).filter((m) => m.night).length,
    workload: workload(state),
    areas: areasOf(state).length,
  };
}

/** The work-zone sheet for one person: the whole zoo, a work area, or the enclosures picked. */
export function zonesModel(state, id) {
  const m = (state.staff ?? []).find((x) => x.id === id);
  if (!m) return null;
  return {
    id,
    name: m.name,
    role: m.role,
    all: !m.zone && m.area == null,
    areas: areasOf(state).map((a) => ({ id: a.id, name: a.name, color: AREA_COLORS[a.color], on: m.area === a.id, enclosures: a.enclosures.length })),
    enclosures: enclosuresOf(state).map((p) => ({ id: p.id, place: placeOf(state, p.id), on: m.area == null && !!m.zone?.includes(p.id), animals: state.animals.filter((a) => a.enclosure === p.id).length })),
  };
}

/**
 * The work-areas sheet (PRD §9, the approved M3 zones screen): every area with its colour and how many work there;
 * the one being edited with its name, colour, people and enclosures.
 */
export function areasModel(state, selected = null) {
  const list = areasOf(state);
  const a = findArea(state, selected) ?? list[0] ?? null;
  const inIt = a ? staffInArea(state, a.id) : [];
  return {
    areas: list.map((x) => ({ id: x.id, name: x.name, color: AREA_COLORS[x.color], staff: staffInArea(state, x.id).length, enclosures: x.enclosures.length })),
    full: list.length >= AREA_MAX,
    colors: AREA_COLORS,
    selected: a
      ? {
          id: a.id,
          name: a.name,
          color: a.color,
          staff: (state.staff ?? []).map((m) => ({ id: m.id, name: m.name, role: m.role, on: inIt.includes(m), elsewhere: m.area != null && m.area !== a.id ? findArea(state, m.area)?.name ?? null : null })),
          enclosures: enclosuresOf(state).map((p) => ({ id: p.id, place: placeOf(state, p.id), on: a.enclosures.includes(p.id), animals: state.animals.filter((x) => x.enclosure === p.id).length })),
        }
      : null,
  };
}

/** The shop's Conservation section (PRD §11.9): every project, how often it was funded, and the price now. */
export function conservationModel(state) {
  const pr = progressOf(state);
  const can = canFund(state, ECONOMY.projects[0].id);
  return {
    locked: isUnlocked(state, 'conservation') ? 0 : ECONOMY.conservationUnlock,
    cost: projectCost(state),
    short: !can.ok && can.reason === 'coins',
    funded: Object.values(pr.projects).reduce((a, b) => a + b, 0),
    projects: ECONOMY.projects.map((p) => ({ ...p, funded: pr.projects[p.id] ?? 0 })),
  };
}
