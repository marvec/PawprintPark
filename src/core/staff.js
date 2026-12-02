// Staff (PRD §9): caretakers, janitors, guards and vets. Candidates on a hiring list that refreshes weekly, each with
// a work quality, a speed and a monthly wage; work zones; capacity in work points a day; the workload against it per
// role, with hiring hints; night shifts only with staff quarters; and missed wages (unpaid, then quitting).
//
// Staff do the same chores as the keeper, through the same core actions (`doChore` in chores.js, `vetVisit` in
// illness.js), each hour of their shift, without the XP (PRD §12.1). What they can't cover is left for the keeper
// and shows up as alerts.

import { CARE, NEEDS } from '../data/animals.js';
import { ECONOMY } from '../data/economy.js';
import { PERSON_NAMES, PERSON_SURNAMES } from '../data/people.js';
import { zoneIds } from './areas.js';
import { doChore, feederWants } from './chores.js';
import { enclosuresOf } from './care.js';
import { wearsKit } from './enclosure.js';
import { footprintRect } from './paths.js';
import { vetVisit } from './illness.js';
import { residentsOf } from './needs.js';
import { createRng, hashString } from './rng.js';
import { spend } from './ledger.js';
import { DAYS_PER_MONTH, HOURS_PER_DAY, MINUTES_PER_DAY, MINUTES_PER_HOUR } from './time.js';

export const ROLES = /** @type {const} */ (['caretaker', 'janitor', 'guard', 'vet']);

/**
 * @typedef {{ id: string, role: typeof ROLES[number], name: string, seed: number, quality: number, speed: number,
 *   wage: number }} Candidate
 * @typedef {Candidate & { id: number, zone: number[] | null, area?: number | null, night: boolean, hired: number,
 *   unpaid: number, carry: number, done: number, task: null | { enclosure: number | null, kind: string,
 *   minute: number } }} Employee
 *   `zone`: enclosure ids picked for them, or null for the whole zoo; `area`: the work area they're in (areas.js),
 *   which wins over `zone`; `unpaid`: paydays missed in a row; `carry`: work points not yet
 *   used; `done`: points worked today; `task`: what they did last (the scene walks them there).
 */

const lerp = (a, b, t) => a + (b - a) * t;
const shiftHours = () => ECONOMY.dayShift[1] - ECONOMY.dayShift[0];

export const isRoleUnlocked = (state, role) => (state.level ?? 1) >= (ECONOMY.staffUnlock[role] ?? 1);
export const roleLevel = (role) => ECONOMY.staffUnlock[role] ?? 1;

/** A monthly wage from quality (1–5) and speed: better staff cost more (economy.md §3.3). Whole 5s. */
export function wageOf(role, quality, speed) {
  const [lo, hi] = ECONOMY.staffRoles[role].wage;
  const [s0, s1] = ECONOMY.staffSpeed;
  const base = lerp(lo, hi, (quality - 1) / 4) * (0.9 + (0.2 * (speed - s0)) / (s1 - s0));
  return Math.round(base / 5) * 5;
}

/**
 * Capacity a day: work points for caretakers and janitors, enclosures covered for guards, animals for vets. Quality
 * and speed set it; unpaid staff work at a share of it.
 */
export function capacityOf(m) {
  const [lo, hi] = ECONOMY.staffRoles[m.role].capacity;
  const c = lerp(lo, hi, (m.quality - 1) / 4) * m.speed * (m.unpaid ? ECONOMY.unpaidMorale : 1);
  return m.role === 'guard' ? Math.round(c) : c;
}

/**
 * The best work quality on the hiring list at a level (PRD §12.1: staff upgrades): `staffQuality.start` at first,
 * then each better quality from its level.
 */
export function bestQuality(level = 1) {
  let q = ECONOMY.staffQuality.start;
  for (const [quality, at] of Object.entries(ECONOMY.staffQuality.unlock)) if (level >= at) q = Math.max(q, Number(quality));
  return q;
}

/** The hiring week a minute falls in. */
export const hiringWeek = (minute) => Math.floor(minute / (ECONOMY.hiringDays * MINUTES_PER_DAY));

/**
 * The hiring list (PRD §9): a few candidates per role, from the seed and the week, refreshed weekly. Candidates
 * already hired this week are gone from it. Their quality is capped by the zoo's level (`bestQuality`), after the
 * draw, so the rest of the list stays the same.
 * @returns {Candidate[]}
 */
export function hiringList(state, minute = state.clock.minute) {
  const week = hiringWeek(minute);
  const taken = state.hiring?.week === week ? state.hiring.taken : [];
  const out = [];
  const best = bestQuality(state.level ?? 1);
  for (const role of ROLES) {
    for (let i = 0; i < ECONOMY.hiringPerRole; i++) {
      const seed = hashString(`${state.seed}:hire:${week}:${role}:${i}`);
      const rng = createRng(seed);
      const r = rng.next();
      const quality = Math.min(best, r < 0.25 ? 1 : r < 0.55 ? 2 : r < 0.8 ? 3 : r < 0.94 ? 4 : 5);
      const [s0, s1] = ECONOMY.staffSpeed;
      const speed = Math.round(lerp(s0, s1, rng.next()) * 100) / 100;
      const name = `${rng.pick(PERSON_NAMES)} ${rng.pick(PERSON_SURNAMES)}`;
      const id = `${week}:${role}:${i}`;
      if (taken.includes(id)) continue;
      out.push({ id, role, name, seed, quality, speed, wage: wageOf(role, quality, speed) });
    }
  }
  return out;
}

export const staffOf = (state) => (state.staff ??= []);

/** Hires a candidate from this week's list. No fee: the wage is paid monthly. */
export function hire(state, candidateId, minute = state.clock.minute) {
  const c = hiringList(state, minute).find((x) => x.id === candidateId);
  if (!c) return { ok: false, reason: 'gone' };
  if (!isRoleUnlocked(state, c.role)) return { ok: false, reason: 'level', level: roleLevel(c.role) };
  if (state.coins < c.wage) return { ok: false, reason: 'coins', cost: c.wage };
  const week = hiringWeek(minute);
  if (state.hiring?.week !== week) state.hiring = { week, taken: [] };
  state.hiring.taken.push(c.id);
  /** @type {Employee} */
  const m = { ...c, id: state.nextId++, zone: null, area: null, night: false, hired: minute, unpaid: 0, carry: 0, done: 0, task: null };
  staffOf(state).push(m);
  return { ok: true, staff: m };
}

/**
 * Lets someone go, paying what they earned since the last payday (or since they were hired). Like payday, the
 * coins never go below zero: short of coins, they get what there is.
 */
export function fire(state, id, minute = state.clock.minute) {
  const m = staffOf(state).find((x) => x.id === id);
  if (!m) return { ok: false, reason: 'gone' };
  const month = DAYS_PER_MONTH * MINUTES_PER_DAY;
  const since = Math.max(m.hired, Math.floor(minute / month) * month);
  const paid = Math.min(wageDue({ ...m, hired: since }, minute), Math.max(0, state.coins));
  if (paid > 0) spend(state, 'wages', paid);
  state.staff = state.staff.filter((x) => x !== m);
  return { ok: true, staff: m, paid };
}

/**
 * Sets a work zone: chosen enclosures, or null for the whole zoo. Unknown ids are dropped. Someone in a work area
 * (areas.js) leaves it.
 */
export function setZone(state, id, zone) {
  const m = staffOf(state).find((x) => x.id === id);
  if (!m) return { ok: false, reason: 'gone' };
  const heads = new Set(enclosuresOf(state).map((p) => p.id));
  const list = zone == null ? null : [...new Set(zone)].filter((e) => heads.has(e));
  m.zone = list && list.length ? list : null;
  m.area = null;
  return { ok: true, zone: m.zone };
}

/** Beds for night staff: staff quarters × beds each. */
export const nightBeds = (state) => state.placements.filter((p) => p.kind === 'quarters').length * ECONOMY.quartersBeds;

/** Puts someone on the night shift (needs a free bed in the staff quarters) or back on days. */
export function setShift(state, id, night) {
  const m = staffOf(state).find((x) => x.id === id);
  if (!m) return { ok: false, reason: 'gone' };
  if (night && !m.night) {
    const used = staffOf(state).filter((x) => x.night).length;
    if (!nightBeds(state)) return { ok: false, reason: 'quarters' };
    if (used >= nightBeds(state)) return { ok: false, reason: 'beds' };
  }
  m.night = !!night;
  return { ok: true, night: m.night };
}

/** Whether someone works this hour of the day: day staff 6:00–18:00, night staff the rest. */
export function onShift(m, hourOfDay) {
  const [a, b] = ECONOMY.dayShift;
  const day = hourOfDay >= a && hourOfDay < b;
  return m.night ? !day : day;
}

/** The enclosures someone looks after: their work area's, their own picked ones, or every enclosure. */
export function zoneOf(state, m) {
  const all = enclosuresOf(state);
  const ids = zoneIds(state, m);
  if (!ids) return all;
  return all.filter((p) => ids.includes(p.id));
}

// ---- Guards: coverage (PRD §10.3) ---------------------------------------------------------------------------------

const centre = (p) => {
  const r = footprintRect(p);
  return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
};

/**
 * The enclosures guards cover this hour: each guard on shift covers as many enclosures as their capacity, nearest
 * to their post first (the first enclosure of their zone, or the gate), within their zone.
 * @returns {Set<number>}
 */
export function guardCoverage(state, hourOfDay) {
  const covered = new Set();
  const gate = state.placements.find((p) => p.kind === 'entrance-gate');
  for (const m of staffOf(state)) {
    if (m.role !== 'guard' || !onShift(m, hourOfDay)) continue;
    const zone = zoneOf(state, m).filter((p) => !covered.has(p.id));
    const post = zoneIds(state, m) ? (zone[0] ?? null) : gate;
    if (!post) continue;
    const at = centre(post);
    zone.sort((a, b) => {
      const ca = centre(a);
      const cb = centre(b);
      return Math.hypot(ca.x - at.x, ca.z - at.z) - Math.hypot(cb.x - at.x, cb.z - at.z) || a.id - b.id;
    });
    for (const p of zone.slice(0, capacityOf(m))) covered.add(p.id);
  }
  return covered;
}

// ---- Work each hour ---------------------------------------------------------------------------------------------

const P = () => ECONOMY.workPoints;

/** A caretaker's jobs in one enclosure, most urgent first: [kind, points, chore]. */
function caretakerJobs(state, p, minute) {
  const jobs = [];
  const care = p.care;
  const residents = residentsOf(state, p.id);
  if (residents.length && feederWants(state, p, minute)) jobs.push({ kind: 'feed', urgent: true });
  if (residents.length && (care.water < 60 || care.waterQuality < 70)) jobs.push({ kind: 'water', urgent: true });
  for (const serial of care.poop) jobs.push({ kind: 'poop', serial });
  if (care.cleanliness < 60) jobs.push({ kind: 'clean' });
  return jobs;
}

/** Spends someone's points on a chore through the keeper's own action. */
function work(state, m, chore, points, minute, events) {
  const r = doChore(state, { ...chore, x: 0, z: 0, ok: true }, minute);
  if (!r.ok) return false;
  m.carry -= points;
  m.done += points;
  m.task = { enclosure: chore.enclosure, kind: chore.kind, minute };
  addWork(state, m.role, points);
  if (r.event?.type === 'treated') events.push({ ...r.event, by: m.id });
  return true;
}

/** Today's points worked per role (for the statistics page). */
function addWork(state, role, points) {
  const w = (state.work ??= { day: {}, last: {} });
  w.day[role] = (w.day[role] ?? 0) + points;
}

/**
 * One hour of everyone's shift: caretakers feed, water, pick up poop and clean; janitors repair fences and worn
 * equipment, clean the toilets, empty the bins and pick up litter; vets check and treat the sick (no call-out fee). Guards just stand guard (coverage).
 * @returns {object[]} events
 */
export function staffHour(state, hour) {
  const minute = hour * MINUTES_PER_HOUR;
  const hod = hour % HOURS_PER_DAY;
  const events = [];
  for (const m of staffOf(state)) {
    if (!onShift(m, hod) || m.role === 'guard') continue;
    m.carry = Math.min(m.carry + capacityOf(m) / shiftHours(), capacityOf(m) / 2);
    const zone = zoneOf(state, m);
    if (m.role === 'caretaker') {
      // Urgent jobs everywhere first (food and water), then the rest, enclosure by enclosure.
      for (const urgent of [true, false]) {
        for (const p of zone) {
          for (const j of caretakerJobs(state, p, minute)) {
            if (!!j.urgent !== urgent) continue;
            const pts = P()[j.kind];
            if (m.carry < pts) break;
            work(state, m, { kind: j.kind, enclosure: p.id, serial: j.serial }, pts, minute, events);
          }
        }
      }
    } else if (m.role === 'janitor') {
      for (const p of zone) {
        if (!(p.care.broken || p.care.fence < 50) || m.carry < P().repair) continue;
        if (work(state, m, { kind: 'repair', enclosure: p.id }, P().repair, minute, events) && p.care.fence >= 100) events.push({ type: 'repaired', enclosure: p.id, by: m.id });
      }
      // Then worn equipment (PRD §9), where animals use it.
      for (const p of zone) {
        if ((p.care.kit ?? 100) >= CARE.kitWornBelow || m.carry < P().fix || !wearsKit(state, p) || !residentsOf(state, p.id).length) continue;
        work(state, m, { kind: 'fix', enclosure: p.id }, P().fix, minute, events);
      }
      const c = state.crowd;
      if (c && c.toilets < 70 && m.carry >= P().toilet && state.placements.some((p) => p.kind === 'toilet')) {
        c.toilets = 100;
        m.carry -= P().toilet;
        m.done += P().toilet;
        addWork(state, m.role, P().toilet);
        m.task = { enclosure: state.placements.find((p) => p.kind === 'toilet').id, kind: 'toilet', minute };
      }
      // The bins, once they're getting full: as many as the points allow, each emptying its share.
      const bins = state.placements.filter((p) => p.kind === 'bin');
      if (c && bins.length && (c.bins ?? 0) >= ECONOMY.binEmptyAt * ECONOMY.binHolds * bins.length && m.carry >= P().bin) {
        const k = Math.min(bins.length, Math.floor(m.carry / P().bin));
        c.bins -= (c.bins * k) / bins.length;
        m.carry -= k * P().bin;
        m.done += k * P().bin;
        addWork(state, m.role, k * P().bin);
        m.task = { enclosure: bins[0].id, kind: 'bin', minute };
      }
      if (c && c.litter >= 1 && m.carry >= P().litter) {
        const pieces = Math.min(Math.floor(c.litter), Math.floor(m.carry / P().litter));
        c.litter -= pieces;
        m.carry -= pieces * P().litter;
        m.done += pieces * P().litter;
        addWork(state, m.role, pieces * P().litter);
        if (pieces) m.task = { enclosure: null, kind: 'litter', minute };
      }
    } else if (m.role === 'vet') {
      for (const p of zone) {
        for (const a of residentsOf(state, p.id)) {
          const ill = a.illness;
          // An animal on the loose is caught first (escapes.js).
          if (!ill || a.escape || m.carry < P().medicine) continue;
          // A check is due: new cases at once, the next one when the illness says.
          if (ill.nextCheck != null && ill.nextCheck > minute) continue;
          if (state.vetCalls.some((c) => c.animal === a.id && c.kind !== 'tranquilliser')) continue;
          const e = vetVisit(a, minute);
          events.push({ ...e, by: m.id });
          m.carry -= P().medicine;
          m.done += P().medicine;
          addWork(state, m.role, P().medicine);
          m.task = { enclosure: p.id, kind: 'medicine', minute };
        }
      }
    }
  }
  return events;
}

/** At midnight: yesterday's work goes into `last` (the statistics page), and everyone starts the day fresh. */
export function staffDay(state) {
  const w = (state.work ??= { day: {}, last: {} });
  w.last = w.day;
  w.day = {};
  for (const m of staffOf(state)) m.done = 0;
}

// ---- Wages (PRD §9, §11.4) -------------------------------------------------------------------------------------

/** What someone is owed this payday: the month's wage, less for someone hired during the month. */
export function wageDue(m, minute) {
  const month = DAYS_PER_MONTH * MINUTES_PER_DAY;
  return Math.round(m.wage * Math.min(1, Math.max(0, (minute - m.hired) / month)));
}

export const monthlyWages = (state) => staffOf(state).reduce((s, m) => s + m.wage, 0);

/**
 * Payday, at the start of each month. Staff are paid in the order they were hired while the coins last. Someone not
 * paid becomes unpaid (they work at a share of their capacity, and the player is warned); missed twice in a row,
 * they quit.
 * @returns {object[]} events
 */
export function payday(state, minute) {
  const events = [];
  const unpaid = [];
  const quit = [];
  for (const m of [...staffOf(state)]) {
    const due = wageDue(m, minute);
    if (due <= state.coins) {
      spend(state, 'wages', due);
      m.unpaid = 0;
      continue;
    }
    if (m.unpaid >= 1) {
      quit.push(m.name);
      state.staff = state.staff.filter((x) => x !== m);
    } else {
      m.unpaid = 1;
      unpaid.push(m.id);
    }
  }
  if (unpaid.length) events.push({ type: 'unpaid', staff: unpaid, count: unpaid.length });
  if (quit.length) events.push({ type: 'quit', names: quit, count: quit.length });
  return events;
}

// ---- Workload against capacity (PRD §9, §11.8) ------------------------------------------------------------------

/**
 * Each role's daily work against its staff's capacity, with a hiring hint (economy.md §3.3). Caretakers: feeding,
 * water, poop and cleaning in enclosures with animals; janitors: fence and equipment repairs, litter, bins and toilets; guards: the
 * enclosures with animals; vets: the animals.
 * @returns {{ role: string, work: number, capacity: number, load: number | null, hire: number, staff: number,
 *   unlocked: boolean }[]}
 */
export function workloadOf(state, visitors = state.crowd?.dayVisitors ?? 0) {
  const P = ECONOMY.workPoints;
  const work = { caretaker: 0, janitor: 0, guard: 0, vet: state.animals.length };
  for (const p of enclosuresOf(state)) {
    const residents = residentsOf(state, p.id);
    const size = residents.reduce((s, a) => s + NEEDS[a.species].size, 0);
    if (residents.length) {
      const piles = residents.reduce((s, a) => s + HOURS_PER_DAY / CARE.poopHours[NEEDS[a.species].size], 0);
      const dirt = HOURS_PER_DAY * CARE.dirtPerAnimal * size;
      work.caretaker += P.feed + P.water + piles * P.poop + (dirt / 40) * P.clean;
      work.guard += 1;
    }
    work.janitor += ((CARE.fenceWearPerDay + CARE.fenceWearPerSize * size) / 50) * P.repair;
    if (residents.length && wearsKit(state, p)) work.janitor += ((CARE.kitWearPerDay + CARE.kitWearPerSize * size) / CARE.kitWornBelow) * P.fix;
  }
  const bins = state.placements.filter((p) => p.kind === 'bin').length;
  work.janitor += litterPerDay(visitors, bins) * P.litter;
  // Emptying the bins: what they catch a day, a bin's worth at a time.
  if (bins) work.janitor += ((visitors * ECONOMY.litterPerVisitor * binCatchShare(visitors, bins)) / (ECONOMY.binEmptyAt * ECONOMY.binHolds)) * P.bin;
  if (state.placements.some((p) => p.kind === 'toilet')) work.janitor += ((visitors * ECONOMY.toiletDirt) / 100 / 30) * P.toilet;
  return ROLES.map((role) => {
    const team = staffOf(state).filter((m) => m.role === role);
    const capacity = team.reduce((s, m) => s + capacityOf(m), 0);
    const w = Math.round(work[role] * 10) / 10;
    const [lo, hi] = ECONOMY.staffRoles[role].capacity;
    const typical = (lo + hi) / 2;
    const load = capacity > 0 ? w / capacity : w > 0 ? null : 0;
    const hire = w > capacity * ECONOMY.workloadHint ? Math.max(1, Math.ceil((w - capacity) / typical)) : 0;
    return { role, work: w, capacity: Math.round(capacity * 10) / 10, load, hire, staff: team.length, unlocked: isRoleUnlocked(state, role) };
  });
}

/** The share of the litter this many bins catch for this many visitors (when they have room). */
export const binCatchShare = (visitors, bins) => ECONOMY.binCatch * Math.min(1, (bins * ECONOMY.binServes) / Math.max(1, visitors));

/** Litter pieces a day from this many visitors with this many bins. */
export function litterPerDay(visitors, bins) {
  return visitors * ECONOMY.litterPerVisitor * (1 - binCatchShare(visitors, bins));
}
